export const metadata = {
  title: "Otzar HaSefarim MCP",
  description: "MCP server over a personal Hebrew seforim full-text archive",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
