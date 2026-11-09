import "./globals.css";

export const metadata = {
  title: "HP-OS",
  description: "The lightweight operational engine behind websites built by LMNL.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
