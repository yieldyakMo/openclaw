import "./globals.css";
import "./server-shims";
import Providers from "./providers";

export const metadata = {
  title: "$HAIL — THE LAST PLAY",
  description: "On-chain game UI"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
