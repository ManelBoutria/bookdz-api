const jwt = require("jsonwebtoken");

// Reads "Authorization: Bearer <token>" and returns the token (or null)
function getToken(req) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");
  return type === "Bearer" && token ? token : null;
}

// Asks Auth0 who owns an OAuth2 access token (Google sign-in goes through Auth0)
async function fetchAuth0Profile(token) {
  const domain = process.env.AUTH0_DOMAIN;
  if (!domain) return null;
  const res = await fetch(`https://${domain}/userinfo`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return res.json();
}

// Protects a route: accepts our own JWT, or a raw Auth0 access token (customer only)
async function protect(req, res, next) {
  const token = getToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required: missing token" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: decoded.id, role: decoded.role, provider: "local" };
    return next();
  } catch (err) {
    // not a valid JWT of ours: maybe it is an OAuth2 access token
  }

  try {
    const profile = await fetchAuth0Profile(token);
    if (profile) {
      req.user = {
        id: `auth0:${profile.sub}`,
        name: profile.name || profile.nickname,
        role: "customer",
        provider: "auth0",
      };
      return next();
    }
  } catch (err) {
    // Auth0 unreachable: treat as invalid token
  }

  return res.status(401).json({ message: "Invalid or expired token" });
}

// Only sellers (role "admin") may continue
function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Forbidden: seller access required" });
  }
  next();
}

// Only buyers with a real account in our database
function customerOnly(req, res, next) {
  if (!req.user || req.user.role !== "customer" || req.user.provider !== "local") {
    return res.status(403).json({ message: "Forbidden: buyer account required" });
  }
  next();
}

module.exports = { protect, adminOnly, customerOnly, fetchAuth0Profile };
