const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, default: "" }, // empty for Google (Auth0) accounts
    // "customer" = buyer, "admin" = seller (can manage ONLY their own books)
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    phone: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    shopName: { type: String, default: "", trim: true },
    provider: { type: String, default: "local" }, // "local" or "google"
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
