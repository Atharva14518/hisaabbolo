import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import "./khata.css";

export const metadata = {
  title: "HisaabBolo · Dukaan counter",
  description: "A voice-first udhaar notebook for the kirana counter.",
};

export default function Layout({ children }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
