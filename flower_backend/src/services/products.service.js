const { Product, Order, Purchase, Vendor, UNITS } = require('../models');
const { httpError } = require('../utils/http');
const { parsePrice } = require('../utils/money');
const { audit } = require('./ledger.service');

/**
 * What the business buys and sells. Prices here are the defaults a new order
 * or purchase starts from; each bill keeps the rate actually used.
 */

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function productFields(body) {
  const name = String(body.name || '').trim().replace(/\s+/g, ' ');
  const category = String(body.category || '').trim();
  if (!name) throw httpError(400, 'Product name is required');
  if (!category) throw httpError(400, 'Category is required');
  if (!UNITS.includes(body.unit)) throw httpError(400, `Choose a unit: ${UNITS.join(', ')}`);
  return {
    name,
    nameKey: name.toLowerCase(),
    category,
    unit: body.unit,
    purchasePrice: parsePrice(body.purchasePrice, 'Purchase price'),
    sellingPrice: parsePrice(body.sellingPrice, 'Selling price'),
    isActive: body.isActive === undefined ? true : !!body.isActive
  };
}

const duplicate = (err) => {
  if (err && err.code === 11000) throw httpError(409, 'A product with this name already exists');
  throw err;
};

async function listProducts({ q, category, active } = {}) {
  const filter = {};
  if (q) filter.name = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
  if (category) filter.category = category;
  if (active === 'true') filter.isActive = true;
  const [items, categories] = await Promise.all([
    Product.find(filter).sort({ name: 1 }).lean(),
    Product.distinct('category')
  ]);
  return { items, categories: categories.sort(), units: UNITS };
}

async function createProduct(user, body) {
  const product = await Product.create(productFields(body)).catch(duplicate);
  await audit(user, 'product.create', 'Product', product._id, { name: product.name });
  return product;
}

async function updateProduct(user, id, body) {
  const product = await Product.findById(id);
  if (!product) throw httpError(404, 'Product not found');
  Object.assign(product, productFields(body));
  await product.save().catch(duplicate);
  await audit(user, 'product.update', 'Product', product._id, { name: product.name });
  return product;
}

/** Only a product no bill mentions can be deleted; otherwise mark it inactive. */
async function deleteProduct(user, id) {
  const product = await Product.findById(id);
  if (!product) throw httpError(404, 'Product not found');
  const [sold, bought] = await Promise.all([
    Order.exists({ 'items.productId': product._id }),
    Purchase.exists({ 'items.productId': product._id })
  ]);
  if (sold || bought) {
    throw httpError(409, 'This product is on orders or purchases, so it cannot be deleted. Mark it inactive instead.');
  }
  await Vendor.updateMany({ productIds: product._id }, { $pull: { productIds: product._id } });
  await product.deleteOne();
  await audit(user, 'product.delete', 'Product', product._id, { name: product.name });
  return { ok: true };
}

module.exports = { listProducts, createProduct, updateProduct, deleteProduct, escapeRegex };
