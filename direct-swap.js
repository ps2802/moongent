const { Connection, Keypair, VersionedTransaction, PublicKey } = require('@solana/web3.js');
const axios = require('axios');
const bs58 = require('bs58');

// Load wallet from environment
const PRIVATE_KEY_B58 = process.env.WALLET_PRIVATE_KEY_B58;
if (!PRIVATE_KEY_B58) {
  console.error('[SWAP] WALLET_PRIVATE_KEY_B58 not set in environment');
  console.error('[SWAP] Generate with: node -e "const {Keypair}=require(\'@solana/web3.js\'); const bs58=require(\'bs58\'); const kp=Keypair.generate(); console.log(\'PUB=\',kp.publicKey.toBase58()); console.log(\'PRIV_B58=\',bs58.encode(kp.secretKey));"');
  process.exit(1);
}

// Initialize wallet
let wallet;
try {
  const secretKey = bs58.decode(PRIVATE_KEY_B58);
  wallet = Keypair.fromSecretKey(secretKey);
  console.log(`[SWAP] Wallet loaded: ${wallet.publicKey.toString()}`);
} catch (e) {
  console.error('[SWAP] Failed to load wallet:', e.message);
  process.exit(1);
}

// Initialize connection (use provided RPC or public)
const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const connection = new Connection(RPC_URL, {
  commitment: 'confirmed',
  confirmTransactionInitialTimeout: 60000
});

console.log(`[SWAP] RPC endpoint: ${RPC_URL}`);

/**
 * Execute swap via Jupiter v6 API
 * @param {string} inputMint - Input token mint
 * @param {string} outputMint - Output token mint  
 * @param {number} amount - Amount in UI units (not lamports)
 * @param {number} inputDecimals - Decimals of input token
 * @param {number} slippageBps - Slippage in basis points (default 100 = 1%)
 * @returns {Promise<{success: boolean, signature?: string, error?: string}>}
 */
async function executeDirectSwap({
  inputMint,
  outputMint,
  amount,
  inputDecimals = 6,
  slippageBps = 100
}) {
  console.log(`\n[SWAP] Starting: ${amount} ${inputMint} -> ${outputMint}`);
  console.log(`[SWAP] Wallet: ${wallet.publicKey.toString()}`);
  
  try {
    // Convert amount to lamports
    const amountInLamports = Math.floor(amount * Math.pow(10, inputDecimals));
    
    // Step 1: Get quote from Jupiter
    console.log('[SWAP] Step 1: Getting quote...');
    const quoteUrl = `https://api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountInLamports}&slippageBps=${slippageBps}`;
    
    const quoteResponse = await axios.get(quoteUrl, { timeout: 30000, headers: { 'x-api-key': process.env.JUPITER_API_KEY } });
    const quote = quoteResponse.data;
    
    if (!quote || quote.error) {
      return { 
        success: false, 
        error: quote?.error || 'No quote returned from Jupiter'
      };
    }
    
    console.log('[SWAP] Quote received:', {
      inAmount: quote.inAmount,
      outAmount: quote.outAmount,
      priceImpact: quote.priceImpactPct + '%'
    });
    
    // Step 2: Get swap transaction
    console.log('[SWAP] Step 2: Getting swap transaction...');
    const swapResponse = await axios.post(
      'https://api.jup.ag/swap/v1/swap',
      {
        quoteResponse: quote,
        userPublicKey: wallet.publicKey.toString(),
        wrapAndUnwrapSol: true,
        prioritizationFeeLamports: 10000 // 0.001 SOL priority fee
      },
      {
        headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.JUPITER_API_KEY },
        timeout: 30000
      }
    );
    
    const swapResult = swapResponse.data;
    
    if (!swapResult.swapTransaction) {
      return { 
        success: false, 
        error: 'No swap transaction returned from Jupiter'
      };
    }
    
    // Step 3: Deserialize and sign
    console.log('[SWAP] Step 3: Deserializing transaction...');
    const swapTransactionBuf = Buffer.from(swapResult.swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
    
    console.log('[SWAP] Signing transaction...');
    transaction.sign([wallet]);
    
    // Step 4: Send transaction
    console.log('[SWAP] Step 4: Sending transaction...');
    const serializedTransaction = Buffer.from(transaction.serialize());
    
    const signature = await connection.sendRawTransaction(serializedTransaction, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3
    });
    
    console.log(`[SWAP] Transaction sent: ${signature}`);
    
    // Step 5: Confirm transaction
    console.log('[SWAP] Step 5: Confirming transaction...');
    const confirmation = await connection.confirmTransaction(signature, 'confirmed');
    
    if (confirmation.value.err) {
      return {
        success: false,
        error: `Transaction failed: ${JSON.stringify(confirmation.value.err)}`,
        signature
      };
    }
    
    console.log(`[SWAP] ✅ Transaction confirmed: ${signature}`);
    
    return {
      success: true,
      signature
    };
    
  } catch (error) {
    console.error('[SWAP] ❌ Error:', error.message);
    if (error.response) {
      console.error('[SWAP] Response:', error.response.data);
    }
    return {
      success: false,
      error: error.message || 'Unknown swap error'
    };
  }
}

/**
 * Get wallet balances directly from Solana RPC
 */
async function getWalletBalances() {
  try {
    console.log('[BALANCE] Fetching from Solana RPC...');
    
    // Get SOL balance
    const solBalance = await connection.getBalance(wallet.publicKey);
    
    // Get token accounts (for USDC and other tokens)
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
      wallet.publicKey,
      { programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') }
    );
    
    let usdcBalance = 0;
    const tokens = [];
    
    tokenAccounts.value.forEach(account => {
      const parsed = account.account.data.parsed.info;
      const mint = parsed.mint;
      const amount = parseFloat(parsed.tokenAmount.uiAmountString || 0);
      const decimals = parsed.tokenAmount.decimals;
      
      if (mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') {
        usdcBalance = amount;
      }
      
      tokens.push({
        mint,
        balance: amount,
        decimals
      });
    });
    
    return {
      success: true,
      data: {
        publicKey: wallet.publicKey.toString(),
        sol: {
          balance: solBalance / 1e9,
          lamports: solBalance
        },
        usdc: {
          balance: usdcBalance
        },
        tokens
      }
    };
    
  } catch (error) {
    console.error('[BALANCE] Error:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = {
  executeDirectSwap,
  getWalletBalances,
  wallet,
  connection
};
