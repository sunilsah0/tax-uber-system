import { Nav } from "@/components/shared";
export const metadata = { title: "Skattebox" };
// suppressHydrationWarning: browser extensions (e.g. Grammarly) add attributes to <html>/<body> before React loads
export default function L({ children }) { return (<html lang="en" suppressHydrationWarning><body suppressHydrationWarning style={{ margin: 0, font: "15px system-ui, sans-serif", background: "#f6f5f1", color: "#1d2320" }}><Nav />{children}</body></html>); }
