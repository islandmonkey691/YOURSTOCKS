# YOURSTOCKS

A responsive, dark-themed inventory dashboard inspired by the StockPro reference supplied for this project.

## Included
- Dashboard KPI cards, stock overview, category summary, low-stock alerts and activity feed.
- Product records with SKU, description, category, location, quantity, reorder threshold, condition and unit cost.
- Stock-in and stock-out transactions.
- QR code labels for each item.
- Public QR item lookup at `?item=SKU`, with item description and availability.
- Public borrowing-request interface and administrator request review.
- Categories, locations and CSV inventory export.
- Mobile-friendly layout.

## GitHub Pages
This is a static GitHub Pages project. It does not require Vercel. In repository Settings → Pages, select **Deploy from a branch**, branch **main**, folder **/(root)**. Then visit https://islandmonkey691.github.io/YOURSTOCKS/.

## Prototype limitation — read before real use
The current app stores records in the browser's localStorage. That means data is local to the browser/device and is not shared across staff or administrators. There is no real sign-in, secure role enforcement, multi-organization separation, or server-side request processing yet. The visible admin/staff labels are not authentication. Do not store sensitive or official inventory records in this demo.

For production use, connect a secure backend such as Supabase, implement authentication and organization membership, enforce row-level security, and route public QR lookups/requests through validated server-side endpoints. Never place a service-role key in browser code.
