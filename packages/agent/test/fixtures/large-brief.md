# Northwind Outdoor: Storefront v3 brief

Prepared for Matter Design. Version 2.0. Requirements for the v3 storefront, with background and current-state context. Performance should stay fast on mobile (a specific target is to be agreed with the client).

## 1. Background and operating context

Context for the team; this section contains no testable requirements (those begin at section 4).

### 1.1 Company background

Northwind Outdoor began as a single store in regional Victoria in 1998 and now ships across Australia and New Zealand, with a heritage in alpine and bushwalking gear. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

Northwind Outdoor began as a single store in regional Victoria in 1998 and now ships across Australia and New Zealand, with a heritage in alpine and bushwalking gear. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

Northwind Outdoor began as a single store in regional Victoria in 1998 and now ships across Australia and New Zealand, with a heritage in alpine and bushwalking gear. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.2 Logistics and fulfilment

Orders are fulfilled from a distribution centre in Melbourne and a satellite in Auckland, with rules-based carrier selection on weight, destination, and service level. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

Orders are fulfilled from a distribution centre in Melbourne and a satellite in Auckland, with rules-based carrier selection on weight, destination, and service level. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

Orders are fulfilled from a distribution centre in Melbourne and a satellite in Auckland, with rules-based carrier selection on weight, destination, and service level. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.3 Platform and infrastructure

The storefront runs on BigCommerce with a custom Stencil theme and serverless functions, with static assets served through a CDN and images transformed by a managed service. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

The storefront runs on BigCommerce with a custom Stencil theme and serverless functions, with static assets served through a CDN and images transformed by a managed service. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

The storefront runs on BigCommerce with a custom Stencil theme and serverless functions, with static assets served through a CDN and images transformed by a managed service. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.4 Analytics and privacy

Behavioural analytics are collected with consent through a tag manager, and marketing pixels fire only after the shopper accepts the relevant cookie categories. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

Behavioural analytics are collected with consent through a tag manager, and marketing pixels fire only after the shopper accepts the relevant cookie categories. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

Behavioural analytics are collected with consent through a tag manager, and marketing pixels fire only after the shopper accepts the relevant cookie categories. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.5 Accessibility and support

The storefront targets WCAG 2.2 AA and the design system is audited for contrast, focus order, and screen-reader labelling, with support operating seven days a week. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

The storefront targets WCAG 2.2 AA and the design system is audited for contrast, focus order, and screen-reader labelling, with support operating seven days a week. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

The storefront targets WCAG 2.2 AA and the design system is audited for contrast, focus order, and screen-reader labelling, with support operating seven days a week. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.6 Merchandising and buying

The buying team works a seasonal calendar with ranges locked about six months ahead, and sell-through is reviewed weekly against plan. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

The buying team works a seasonal calendar with ranges locked about six months ahead, and sell-through is reviewed weekly against plan. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

The buying team works a seasonal calendar with ranges locked about six months ahead, and sell-through is reviewed weekly against plan. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.7 Security and compliance

Payment handling is delegated to the gateway and the platform's tokenisation, so no card data touches the custom code, and access is governed by least privilege. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

Payment handling is delegated to the gateway and the platform's tokenisation, so no card data touches the custom code, and access is governed by least privilege. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

Payment handling is delegated to the gateway and the platform's tokenisation, so no card data touches the custom code, and access is governed by least privilege. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

### 1.8 Performance and reliability

Error budgets and alerting thresholds are reviewed each sprint, synthetic checks run against the critical paths, and backups are tested by quarterly restore drills. This is background for the delivery team and does not itself impose a testable requirement. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief.

Error budgets and alerting thresholds are reviewed each sprint, synthetic checks run against the critical paths, and backups are tested by quarterly restore drills. It is recorded here so the context behind the requirements is clear to reviewers. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team.

Error budgets and alerting thresholds are reviewed each sprint, synthetic checks run against the critical paths, and backups are tested by quarterly restore drills. Any change to this area would be raised separately and is out of scope for this brief. The detail is illustrative and the exact figures are maintained elsewhere by the relevant team. This is background for the delivery team and does not itself impose a testable requirement.

## 2. Glossary

Reference terms used across the brief.

- **SKU** — The smallest sellable variant of a product, used across inventory and fulfilment. The term is used consistently across this document and the team's internal tooling.
- **GTIN** — The barcode identifier printed on retail packaging. The term is used consistently across this document and the team's internal tooling.
- **3PL** — A third-party logistics provider that stores and ships stock for the retailer. The term is used consistently across this document and the team's internal tooling.
- **WMS** — The warehouse management system tracking stock location, picking, and packing. The term is used consistently across this document and the team's internal tooling.
- **SLA** — A service-level agreement setting support's response and resolution targets. The term is used consistently across this document and the team's internal tooling.
- **CDN** — A content delivery network that caches assets near the shopper. The term is used consistently across this document and the team's internal tooling.
- **PDP** — The product detail page for a single product and its options. The term is used consistently across this document and the team's internal tooling.
- **PLP** — The product listing page showing a filtered grid of products. The term is used consistently across this document and the team's internal tooling.
- **AOV** — Average order value over a period. The term is used consistently across this document and the team's internal tooling.
- **LTV** — Projected revenue from a customer over their relationship. The term is used consistently across this document and the team's internal tooling.
- **Backorder** — An order for an out-of-stock item shipped when replenished. The term is used consistently across this document and the team's internal tooling.
- **Dropship** — Supplier ships directly to the shopper, not via the warehouse. The term is used consistently across this document and the team's internal tooling.
- **Manifest** — The daily list of parcels handed to a carrier. The term is used consistently across this document and the team's internal tooling.
- **Reconciliation** — An overnight job correcting stock counts. The term is used consistently across this document and the team's internal tooling.
- **Feature flag** — A toggle enabling functionality without a deploy. The term is used consistently across this document and the team's internal tooling.
- **Error budget** — The tolerated failure within a reliability target. The term is used consistently across this document and the team's internal tooling.
- **Idempotency** — Repeating a request has the same effect as making it once. The term is used consistently across this document and the team's internal tooling.
- **Webhook** — An outbound callback sent when an event occurs. The term is used consistently across this document and the team's internal tooling.
- **Preference centre** — Where a shopper manages consent and communications. The term is used consistently across this document and the team's internal tooling.
- **Peak** — The high-traffic trading period around seasonal sales. The term is used consistently across this document and the team's internal tooling.
- **Tokenisation** — Replacing card details with a non-sensitive token. The term is used consistently across this document and the team's internal tooling.
- **PCI DSS** — The payment card industry data security standard. The term is used consistently across this document and the team's internal tooling.
- **Fulfilment SLA** — The target time from order to dispatch. The term is used consistently across this document and the team's internal tooling.
- **Chargeback** — A forced reversal initiated through the card scheme. The term is used consistently across this document and the team's internal tooling.
- **Pick rate** — Units picked per hour in the warehouse. The term is used consistently across this document and the team's internal tooling.
- **Carrier** — The company that transports parcels to shoppers. The term is used consistently across this document and the team's internal tooling.
- **Freight class** — A category determining shipping cost and handling. The term is used consistently across this document and the team's internal tooling.
- **Safety stock** — A buffer held to avoid overselling. The term is used consistently across this document and the team's internal tooling.
- **Lead time** — The time from reorder to goods available to sell. The term is used consistently across this document and the team's internal tooling.
- **Markdown** — A reduction applied to clear ageing stock. The term is used consistently across this document and the team's internal tooling.
- **Range** — The set of products offered for a season. The term is used consistently across this document and the team's internal tooling.
- **Planogram** — The layout plan for presenting products. The term is used consistently across this document and the team's internal tooling.
- **Conversion rate** — The share of sessions that result in an order. The term is used consistently across this document and the team's internal tooling.
- **Bounce** — A session that leaves without interaction. The term is used consistently across this document and the team's internal tooling.
- **Attribution** — Assigning credit for a conversion to channels. The term is used consistently across this document and the team's internal tooling.
- **Cohort** — A group of customers grouped by a shared trait. The term is used consistently across this document and the team's internal tooling.
- **Churn** — The rate at which customers stop purchasing. The term is used consistently across this document and the team's internal tooling.
- **Retention** — The share of customers who return to buy again. The term is used consistently across this document and the team's internal tooling.
- **Headless** — A setup where the front end is decoupled from the platform. The term is used consistently across this document and the team's internal tooling.
- **Edge cache** — Caching performed at the CDN edge. The term is used consistently across this document and the team's internal tooling.
- **Rate limit** — A cap on requests over a time window. The term is used consistently across this document and the team's internal tooling.
- **Observability** — The ability to understand a system from its outputs. The term is used consistently across this document and the team's internal tooling.
- **Runbook** — A documented procedure for an operational task. The term is used consistently across this document and the team's internal tooling.
- **Incident** — An unplanned disruption to a service. The term is used consistently across this document and the team's internal tooling.

## 3. Current-state audit

Observations about the existing storefront, provided as context. These are not requirements.

1. Observation: The current checkout loses about a third of shoppers between cart and payment, concentrated on mobile. This is noted for background and is addressed, where relevant, by the requirements below.
2. Observation: Return requests are handled by email today, with no self-service portal, creating support load. This is noted for background and is addressed, where relevant, by the requirements below.
3. Observation: Loyalty is tracked in a spreadsheet exported monthly, so points are not visible to shoppers in real time. This is noted for background and is addressed, where relevant, by the requirements below.
4. Observation: There is no subscription capability; repeat customers reorder manually each time. This is noted for background and is addressed, where relevant, by the requirements below.
5. Observation: Bundles are built as hidden products, so component stock and returns are not handled correctly. This is noted for background and is addressed, where relevant, by the requirements below.
6. Observation: Search relies on the platform default and does not tolerate common misspellings. This is noted for background and is addressed, where relevant, by the requirements below.
7. Observation: Product reviews are collected through a third-party widget that is slow to load on mobile. This is noted for background and is addressed, where relevant, by the requirements below.
8. Observation: The store locator is a static page and does not show live stock. This is noted for background and is addressed, where relevant, by the requirements below.
9. Observation: Gift options are offered only in a free-text order note, which the warehouse often misses. This is noted for background and is addressed, where relevant, by the requirements below.
10. Observation: Wishlists exist only in the shopper's browser and are lost when they switch device. This is noted for background and is addressed, where relevant, by the requirements below.
11. Observation: Address entry has no validation, leading to a meaningful rate of failed deliveries. This is noted for background and is addressed, where relevant, by the requirements below.
12. Observation: The account area shows orders but not subscriptions, loyalty, or saved payment methods together. This is noted for background and is addressed, where relevant, by the requirements below.
13. Observation: Analytics events are inconsistent between pages, making funnel analysis unreliable. This is noted for background and is addressed, where relevant, by the requirements below.
14. Observation: Image weights are high on listing pages, hurting the largest-contentful-paint metric. This is noted for background and is addressed, where relevant, by the requirements below.
15. Observation: The design system lacks documented focus styles, so keyboard navigation is inconsistent. This is noted for background and is addressed, where relevant, by the requirements below.
16. Observation: Promo code errors are generic, so shoppers cannot tell an expired code from an invalid one. This is noted for background and is addressed, where relevant, by the requirements below.
17. Observation: Out-of-stock products remain visible with no notify-me option, so demand goes uncaptured. This is noted for background and is addressed, where relevant, by the requirements below.
18. Observation: Tax and currency display assumes Australia, with New Zealand handled by a manual banner. This is noted for background and is addressed, where relevant, by the requirements below.
19. Observation: Order confirmation emails are plain and omit the expected delivery window. This is noted for background and is addressed, where relevant, by the requirements below.
20. Observation: There is no diff-only re-crawl, so content checks re-read unchanged pages each run. This is noted for background and is addressed, where relevant, by the requirements below.
21. Observation: Support has no shared view of a shopper's recent activity when a call comes in. This is noted for background and is addressed, where relevant, by the requirements below.
22. Observation: Seasonal readiness is assessed manually, with no load testing before peak. This is noted for background and is addressed, where relevant, by the requirements below.
23. Observation: The returns policy copy differs between the help centre and the product page. This is noted for background and is addressed, where relevant, by the requirements below.
24. Observation: Refund timing is not communicated, so shoppers contact support to ask where their money is. This is noted for background and is addressed, where relevant, by the requirements below.

## 4. Returns and refunds

The following rules define the behaviour for returns and refunds. Each is independently testable and must be covered by the test plan, for guests and signed-in shoppers where applicable.

### 4.1 Returns and refunds rule 1

A shopper can start a return within 5 days of delivery from the order detail page, selecting items and a reason. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 4.2 Returns and refunds rule 2

An approved return generates a prepaid shipping label emailed to the shopper and shown in their account. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 4.3 Returns and refunds rule 3

A refund is issued to the original payment method within 5 business days of the warehouse scanning the parcel. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 4.4 Returns and refunds rule 4

If a returned item arrives damaged or used, the refund is held and the shopper is notified with photos and a reason. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 4.5 Returns and refunds rule 5

Final-sale items show a 'no returns' badge on the product page and cannot be selected in the return flow. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 4.6 Returns and refunds rule 6

A partial return of a multi-item order refunds only the returned lines and recalculates any order-level discount. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a returns and refunds context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

## 5. Loyalty points

The following rules define the behaviour for loyalty points. Each is independently testable and must be covered by the test plan, for guests and signed-in shoppers where applicable.

### 5.1 Loyalty points rule 1

A signed-in customer earns 1 loyalty point per dollar spent, excluding tax and shipping, credited when the order ships. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 5.2 Loyalty points rule 2

Points are redeemable at checkout in blocks of 100, each block worth $5 off the order subtotal. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 5.3 Loyalty points rule 3

Loyalty tiers (Bronze, Silver, Gold) are set by rolling 12-month spend and shown on the account dashboard. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 5.4 Loyalty points rule 4

Points earned on an order are reversed if that order is refunded, and the tier is recalculated nightly. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 5.5 Loyalty points rule 5

Points expire 18 months after they are earned; the account shows the next expiry date and amount. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 5.6 Loyalty points rule 6

A customer cannot redeem more points than would cover the order subtotal, and points never apply to gift cards. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a loyalty points context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

## 6. Subscriptions

The following rules define the behaviour for subscriptions. Each is independently testable and must be covered by the test plan, for guests and signed-in shoppers where applicable.

### 6.1 Subscriptions rule 1

A shopper can subscribe to eligible products and choose a delivery cadence of 30, 60, or 90 days. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 6.2 Subscriptions rule 2

A subscription applies a standing 10% discount versus the one-off price, shown on the product page. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 6.3 Subscriptions rule 3

The customer can skip the next delivery, change the cadence, or pause a subscription from the account. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 6.4 Subscriptions rule 4

A failed subscription payment retries for 3 days and notifies the customer before the subscription is paused. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 6.5 Subscriptions rule 5

Cancelling a subscription takes effect after the current period and is confirmed by email. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 6.6 Subscriptions rule 6

A subscription cannot be created for an out-of-stock product; the option is disabled with a reason. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a subscriptions context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

## 7. Bundles and kits

The following rules define the behaviour for bundles and kits. Each is independently testable and must be covered by the test plan, for guests and signed-in shoppers where applicable.

### 7.1 Bundles and kits rule 1

A bundle groups several products at a single discounted price shown against the sum of the parts. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 7.2 Bundles and kits rule 2

A bundle is purchasable only when every component is in stock; otherwise it shows which part is unavailable. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 7.3 Bundles and kits rule 3

Returning one component of a bundle refunds its allocated share of the bundle price, not its standalone price. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 7.4 Bundles and kits rule 4

A bundle discount does not stack with a promo code unless the code is marked bundle-eligible. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 7.5 Bundles and kits rule 5

The cart shows a bundle as one line with its components indented beneath it. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 5 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

### 7.6 Bundles and kits rule 6

A build-your-own kit enforces its slot rules so the shopper cannot check out with an incomplete kit. This applies on desktop and mobile, and every error state must be announced to assistive technology to meet WCAG 2.2 AA. The action is logged against the order or customer id, and the shopper sees a clear confirmation or a specific error.

**Acceptance criteria:**

- When the shopper performs the action in a bundles and kits context, the stated outcome is applied exactly and reflected in the UI without a full reload.
- Numeric thresholds (for example 14 days or percentages) are administrator-configurable without a deploy and do not affect in-progress orders.
- Confirmation, empty, and error states are each defined, keyboard reachable, and recorded in analytics.

