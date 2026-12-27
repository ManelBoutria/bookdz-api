const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, "name is required"], trim: true },
    description: { type: String, default: "" },
    price: {
      type: Number,
      required: [true, "price is required"],
      min: [0, "price must be positive"],
    },
    category: { type: String, default: "General", trim: true },
    // an http(s) link OR a data:image base64 string (photo from the phone)
    imageUrl: { type: String, default: "" },
    stock: { type: Number, default: 0, min: [0, "stock cannot be negative"] },
    // the seller who owns this book
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    sellerName: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Product", productSchema);
