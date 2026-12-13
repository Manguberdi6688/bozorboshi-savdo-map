# Ekspeditor module

- Add the Ekspeditor role to director-managed Login/Parol accounts, role labels, navigation, and access guards.
- Add a Yetkazib berish screen grouped by region, with shop contact/map links, product lines, totals, delivery status, and delivery time.
- Add atomic database actions for delivery and cash/card collection. New orders deduct stock only on delivery; existing orders are marked as already deducted to prevent double deductions. Unpaid balances remain shop debt.
- Let directors monitor the same delivery queue and order history; keep agents' existing permissions unchanged.
- Add business-rule and access tests, verify the built app, and exercise account creation, delivery, payment, stock, debt, and reload behavior with temporary test records.

## Technical notes

Use additive order delivery fields and role enum changes, authenticated RPCs with server-side role checks, the existing shared store/actions, and a new authenticated route. No service-worker or unrelated UI changes.