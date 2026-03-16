const axios   = require('axios');
const Product = require('../models/Product');

// ─── External API config ───────────────────────────────────────────────────
// DummyJSON is a free public API with 194 real products — no key needed.
// Change this URL to any other product API you prefer.
const EXTERNAL_API = 'https://dummyjson.com/products';

// Map DummyJSON product shape → our Product shape
function mapExternalProduct(p) {
  return {
    _id:           `ext_${p.id}`,   // prefix so frontend knows it's external
    name:          p.title,
    brand:         p.brand || p.category || 'General',
    price:         Math.round(p.price * 83), // USD → INR approx
    originalPrice: Math.round((p.price / (1 - p.discountPercentage / 100)) * 83),
    discount:      `${Math.round(p.discountPercentage)}% OFF`,
    rating:        parseFloat(p.rating.toFixed(1)),
    image:         p.thumbnail,
    description:   p.description,
    category:      p.category,
    stock:         p.stock,
    isBestSeller:  p.rating >= 4.5
  };
}

// Fetch products from external API with a timeout
async function fetchFromExternalAPI(search, brand, sort, limit) {
  try {
    let url;
    if (search) {
      url = `${EXTERNAL_API}/search?q=${encodeURIComponent(search)}&limit=${limit}`;
    } else if (brand && brand !== 'All') {
      url = `${EXTERNAL_API}/category/${encodeURIComponent(brand.toLowerCase())}&limit=${limit}`;
    } else {
      url = `${EXTERNAL_API}?limit=${limit}`;
    }

    const response = await axios.get(url, { timeout: 5000 }); // 5s timeout
    let products = (response.data.products || []).map(mapExternalProduct);

    // Apply sort on external results
    if (sort === 'priceLowToHigh')  products.sort((a, b) => a.price - b.price);
    if (sort === 'priceHighToLow')  products.sort((a, b) => b.price - a.price);
    if (sort === 'ratingHighToLow') products.sort((a, b) => b.rating - a.rating);

    return products;
  } catch (err) {
    // Return null on ANY failure so we fall back to DB
    console.warn(`⚠️  External API failed (${err.message}) — falling back to database.`);
    return null;
  }
}

// ─── GET /api/products ─────────────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const {
      search, brand, minPrice, maxPrice,
      sort, page = 1, limit = 30
    } = req.query;

    // ── Step 1: Try external API first ──
    const externalProducts = await fetchFromExternalAPI(search, brand, sort, Number(limit));

    if (externalProducts !== null) {
      // External API succeeded — apply price filter if given (not supported in URL)
      let results = externalProducts;
      if (minPrice) results = results.filter(p => p.price >= Number(minPrice));
      if (maxPrice) results = results.filter(p => p.price <= Number(maxPrice));

      console.log(`✅ Serving ${results.length} products from external API`);
      return res.json({
        products: results,
        total:    results.length,
        pages:    1,
        source:   'external'
      });
    }

    // ── Step 2: External API failed → use MongoDB ──
    console.log('📦 Serving products from database');
    const filter = {};
    if (search) filter.$or = [
      { name:        { $regex: search, $options: 'i' } },
      { brand:       { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
    if (brand && brand !== 'All') filter.brand = brand;
    if (minPrice || maxPrice) filter.price = {
      ...(minPrice && { $gte: Number(minPrice) }),
      ...(maxPrice && { $lte: Number(maxPrice) })
    };

    const sortMap = {
      priceLowToHigh:  { price:  1 },
      priceHighToLow:  { price: -1 },
      ratingHighToLow: { rating: -1 }
    };
    const sortObj = sortMap[sort] || { createdAt: -1 };
    const skip    = (Number(page) - 1) * Number(limit);

    const [products, total] = await Promise.all([
      Product.find(filter).sort(sortObj).skip(skip).limit(Number(limit)),
      Product.countDocuments(filter)
    ]);

    res.json({
      products,
      total,
      pages:  Math.ceil(total / Number(limit)),
      source: 'database'
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── GET /api/products/:id ─────────────────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    // If id starts with 'ext_' it came from the external API — fetch it directly
    if (req.params.id.startsWith('ext_')) {
      const extId = req.params.id.replace('ext_', '');
      const response = await axios.get(`${EXTERNAL_API}/${extId}`, { timeout: 5000 });
      return res.json(mapExternalProduct(response.data));
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── Admin CRUD (always DB) ────────────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const product = await Product.create(req.body);
    res.status(201).json(product);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id, req.body, { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json(product);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: 'Product deleted.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.seedProducts = async (req, res) => {
  try {
    const staticProducts = require('../data/products');
    await Product.deleteMany({});
    const inserted = await Product.insertMany(staticProducts);
    res.json({ message: `Seeded ${inserted.length} products from local data.` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};