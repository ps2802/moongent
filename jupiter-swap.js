const axios = require('axios');
const { Keypair, Transaction, VersionedTransaction, sendAndConfirmTransaction, Connection, PublicKey } = require('@solana/web3.js');

// Jupiter v6 API endpoints
const JUPITER_QUOTE_API = 'https://api.jup.ag/swap/v1/quote';
const JUPITER_SWAP_API = 'https://api.jup.ag/swap/v1/swap';

// Solana connection
const SOLANA_RPC = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
const connection = new Connection(SOLANA_RPC, 'confirmed');

/**
 * Execute a swap directly via Jupiter v6 API
 * @param {Object} params - Swap parameters
 * @returns {Promise<{success: boolean, signature?: string, error?: string}>}
 */
async function executeJupiterSwap({
  inputMint,
  outputMint,
  amount, // in UI amount (not lamports)
  inputDecimals = 6,
  slippageBps = 100,
  userPublicKey,
  walletKeypair // Required for signing
}) {
  console.log(`\n[JUPITER SWAP] Starting swap...`);
  console.log(`[JUPITER SWAP] ${amount} ${inputMint} -> ${outputMint}`);
  
  try {
    // Step 1: Get quote
    const amountInLamports = Math.floor(amount * Math.pow(10, inputDecimals));
    
    const quoteUrl = `${JUPITER_QUOTE_API}?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountInLamports}&slippageBps=${slippageBps}`;
    console.log(`[JUPITER SWAP] Getting quote: ${quoteUrl}`);
    
    const quoteResponse = await axios.get(quoteUrl, { timeout: 30000 });
    const quoteData = quoteResponse.data;
    
    console.log(`[JUPITER SWAP] Quote received:`, JSON.stringify(quoteData, null, 2));
    
    if (!quoteData || !quoteData.routePlan) {
      return { success: false, error: 'No route found for this swap' };
    }
    
    // Step 2: Get swap transaction
    const swapRequest = {
      quoteResponse: quoteData,
      userPublicKey: userPublicKey,
      wrapAndUnwrapSol: true,
      prioritizationFeeLamports: 10000 // 0.001 SOL priority fee
    };
    
    console.log(`[JUPITER SWAP] Requesting swap transaction...`);
    
    const swapResponse = await axios.post(JUPITER_SWAP_API, swapRequest, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000
    });
    
    const swapData = swapResponse.data;
    console.log(`[JUPITER SWAP] Swap response:`, JSON.stringify(swapData, null, 2));
    
    if (!swapData.swapTransaction) {
      return { success: false, error: 'No swap transaction returned from Jupiter' };
    }
    
    // Step 3: Deserialize and sign transaction
    const swapTransactionBuf = Buffer.from(swapData.swapTransaction, 'base64');
    const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
    
    console.log(`[JUPITER SWAP] Transaction deserialized, signing...`);
    
    // Sign the transaction
    transaction.sign([walletKeypair]);
    
    // Step 4: Serialize and send
    const serializedTransaction = Buffer.from(transaction.serialize());
    
    console.log(`[JUPITER SWAP] Sending transaction...`);
    
    const signature = await connection.sendRawTransaction(serializedTransaction, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3
    });
    
    console.log(`[JUPITER SWAP] Transaction sent: ${signature}`);
    
    // Step 5: Wait for confirmation
    console.log(`[JUPITER SWAP] Confirming transaction...`);
    
    let confirmed = false;
    let retries = 30;
    
    while (retries > 0 && !confirmed) {
      const status = await connection.getSignatureStatus(signature);
      
      if (status.value) {
        if (status.value.err) {
          console.error(`[JUPITER SWAP] Transaction failed:`, status.value.err);
          return { 
            success: false, 
            error: `Transaction failed: ${JSON.stringify(status.value.err)}`,
            signature 
          };
        }
        
        if (status.value.confirmationStatus === 'confirmed' || 
            status.value.confirmationStatus === 'finalized') {
          confirmed = true;
          console.log(`[JUPITER SWAP] Transaction confirmed!`);
          break;
        }
      }
      
      retries--;
      await new Promise(r => setTimeout(r, 2000));
    }
    
    if (!confirmed) {
      return { 
        success: false, 
        error: 'Transaction not confirmed within 60 seconds',
        signature 
      };
    }
    
    return { success: true, signature };
    
  } catch (error) {
    console.error(`[JUPITER SWAP] Error:`, error.message);
    if (error.response) {
      console.error(`[JUPITER SWAP] Response:`, error.response.data);
    }
    return { 
      success: false, 
      error: error.message || 'Unknown swap error'
    };
  }
}

module.exports = {
  executeJupiterSwap,
  connection
};
