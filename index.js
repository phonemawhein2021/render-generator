const express = require("express");
const crypto = require("crypto");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

// CORS ခွင့်ပြုပေးခြင်း (Lovable သို့မဟုတ် ပြင်ဆင်ထားသော Frontend မှ လှမ်းခေါ်နိုင်ရန်)
app.use(cors());
app.use(express.json());

// 1. Keypair ထုတ်ပေးသည့် Logic
function generateKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("x25519");
  const pub = publicKey.export({ type: "spki", format: "der" }).slice(12).toString("base64");
  const priv = privateKey.export({ type: "pkcs8", format: "der" }).slice(16).toString("base64");
  return { publicKey: pub, privateKey: priv };
}

// 2. Cloudflare တွင် Device သွားရောက် Register လုပ်သည့် Logic
async function registerDevice(publicKey) {
  const res = await fetch("https://api.cloudflareclient.com/v0a2158/reg", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      key: publicKey,
      install_id: crypto.randomUUID(),
      fcm_token: "",
      tos: new Date().toISOString(),
      model: "PC",
      serial_number: crypto.randomUUID(),
      locale: "en_US",
    }),
  });
  return await res.json();
}

// 3. Render ပေါ်မှာ Browser ကနေ /generate ကို Paste ချရင် တန်းဒေါင်းမည့် API Route
app.get("/generate", async (req, res) => {
  try {
    const endpoints = Array.from({ length: 20 }, (_, i) => `162.159.192.${i + 1}`);
    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];

    const { publicKey, privateKey } = generateKeypair();
    const data = await registerDevice(publicKey);

    const peer = data.config.peers[0];
    const iface = data.config.interface;

    const conf = `[Interface]
PrivateKey = ${privateKey}
Address = ${iface.addresses.v4}/32, ${iface.addresses.v6}/128
DNS = 1.1.1.1, 1.0.0.1, 2606:4700:4700::1111, 2606:4700:4700::1001
MTU = 1280

[Peer]
PublicKey = ${peer.public_key}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ${endpoint}:500
PersistentKeepalive = 20
`;

    // 💡 Render ပေါ်မှာ Browser ကနေ Paste လုပ်တာနဲ့ ဖိုင်တန်းကျလာစေမည့် Headers များ
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${endpoint}.conf"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    
    // Config ဖိုင်ကို Response အနေနဲ့ ပို့ပေးလိုက်ခြင်း
    return res.send(conf);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Server ကို စတင်ပတ်ခြင်း
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
