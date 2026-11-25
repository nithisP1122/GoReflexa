import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";

export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  const baseUrl = (siteConfig.url || "https://goreflexa.com").replace(/\/+$/, "");
  const now = new Date().toISOString();

  const pages = [
    { loc: `${baseUrl}/`, priority: "1.0", changefreq: "daily" },
    { loc: `${baseUrl}/download`, priority: "0.9", changefreq: "weekly" },
    { loc: `${baseUrl}/about`, priority: "0.8", changefreq: "weekly" },
    { loc: `${baseUrl}/pricing`, priority: "0.8", changefreq: "weekly" },
    { loc: `${baseUrl}/faq`, priority: "0.7", changefreq: "weekly" },
    { loc: `${baseUrl}/contact`, priority: "0.6", changefreq: "monthly" },
    { loc: `${baseUrl}/terms`, priority: "0.5", changefreq: "monthly" },
    { loc: `${baseUrl}/privacy`, priority: "0.5", changefreq: "monthly" },
    { loc: `${baseUrl}/refund-policy`, priority: "0.5", changefreq: "monthly" },
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (p) => `  <url>
    <loc>${p.loc}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
