import "./globals.css";
export const metadata = { title: "Leaf Clinic" };
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
