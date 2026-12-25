import "./style.css";

export const metadata = {
  title: "HisaabBolo · Dukaan counter",
  description: "A voice-first udhaar notebook for the kirana counter.",
};

export default function Layout({ children }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
