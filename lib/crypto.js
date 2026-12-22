import crypto from "crypto";
const key = () => { if (!process.env.APP_SECRET) throw new Error("Set APP_SECRET (any long random text) in your environment first"); return crypto.createHash("sha256").update(process.env.APP_SECRET).digest(); };
export const enc = (s) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv), b = Buffer.concat([c.update(s, "utf8"), c.final()]); return [iv, c.getAuthTag(), b].map((x) => x.toString("base64")).join("."); };
export const dec = (s) => { const [iv, tag, b] = s.split(".").map((x) => Buffer.from(x, "base64")), d = crypto.createDecipheriv("aes-256-gcm", key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(b), d.final()]).toString("utf8"); };
