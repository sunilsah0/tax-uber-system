export default {
  // lets other devices on your Wi-Fi/LAN load the dev server (add your PC's IP if yours is different)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*", "*.local"],
  serverExternalPackages: ["imapflow", "mailparser", "tesseract.js", "sharp"],
  outputFileTracingIncludes: { "/api/**/*": ["./tessdata/**", "./node_modules/tesseract.js/**", "./node_modules/tesseract.js-core/**"] },
};
