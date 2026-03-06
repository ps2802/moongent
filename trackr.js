const axios = require("axios");

async function getTokenData(symbol) {
  try {
    const res = await axios.get(
      `https://data.solanatracker.io/tokens/${symbol}`
    );

    const d = res.data;

    return {
      price: d.priceUsd,
      change24h: d.priceChange24h,
      marketCap: d.marketCap,
      liquidity: d.liquidityUsd,
      holders: d.holderCount,
      volume24h: d.volume24h
    };
  } catch (e) {
    return null;
  }
}

module.exports = { getTokenData };
