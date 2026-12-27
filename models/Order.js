const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    name: String,
    price: Number,
    qty: { type: Number, min: 1 },
    imageUrl: { type: String, default: "" },
  },
  { _id: false }
);

// One order = one buyer + one seller (a cart with books from 2 sellers makes 2 orders)
const orderSchema = new mongoose.Schema(
  {
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    buyerName: String,
    buyerEmail: String,
    buyerPhone: String,
    sellerName: String,
    note: { type: String, default: "" },
    items: [itemSchema],
    total: Number,
    status: { type: String, enum: ["new", "processed"], default: "new" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
