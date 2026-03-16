const Product = require('../models/Product');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

exports.chat = async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message || !message.trim())
      return res.status(400).json({ message: 'Message is required.' });

    // Pull live catalog from DB
    const products = await Product.find()
      .select('name brand price discount rating stock isBestSeller')
      .limit(50)
      .lean();

    const catalog = products.length
      ? products.map(p =>
          `• ${p.name} (${p.brand}) — ₹${p.price.toLocaleString('en-IN')}${p.discount ? ` [${p.discount}]` : ''} | Rating: ${p.rating} | ${p.stock > 0 ? 'In stock' : 'Out of stock'}${p.isBestSeller ? ' ⭐ Best Seller' : ''}`
        ).join('\n')
      : 'No products available right now.';

    const systemPrompt = `You are ByteBot, a friendly shopping assistant for ByteBazaar — an Indian online marketplace selling electronics, fashion, fitness gear, home products and more.

Your job:
- Help customers find products from the catalog below
- Compare products, suggest best deals, answer pricing questions
- For order/account issues direct to My Orders page or support@bytebazaar.com
- Be warm, concise and helpful. Always use ₹ for prices.
- Never make up products not in the catalog
- Keep responses under 120 words unless comparing multiple products

Current Product Catalog:
${catalog}`;

    // Build messages array — system + trimmed history + new user message
    const messages = [
      { role: 'system', content: systemPrompt },
      // Keep last 10 messages, skip the initial bot greeting (role:assistant with no prior user msg)
      ...history
        .filter(m => m.role && m.content && m.role !== 'system')
        .slice(-10)
        .filter((m, i, arr) => {
          // Ensure history starts with a user message
          const firstUserIdx = arr.findIndex(x => x.role === 'user');
          return i >= firstUserIdx;
        })
        .map(m => ({
          role:    m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content
        })),
      { role: 'user', content: message }
    ];

    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model:       'llama-3.1-8b-instant',  // free, fast, great for chat
        messages,
        max_tokens:  512,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('Groq API error:', err);
      return res.status(500).json({ message: 'Bot is currently unavailable. Please try again.' });
    }

    const data  = await response.json();
    const reply = data.choices?.[0]?.message?.content || 'Sorry, I could not generate a response.';

    res.json({ reply });
  } catch (err) {
    console.error('Bot error:', err.message);
    res.status(500).json({ message: 'Bot is currently unavailable. Please try again.' });
  }
};