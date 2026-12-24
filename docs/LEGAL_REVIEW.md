# Texts that need a lawyer's review before promotion

Status: **needs lawyer review**. Written as plain business wording, not legal advice. Review before advertising the used market or the technician market.

| Where | Text (AR) | File |
| --- | --- | --- |
| Technician request page and job offers (web) | «مونترا ليست طرفًا في الاتفاق بينك وبين الفني أو الشركة. اتفقا كتابةً على السعر والضمان، ويجب أن يتم أي عمل على المصعد وفق اشتراطات السلامة والأكواد المحلية وبواسطة فني مؤهل.» | `frontend-client/components/legal/SafetyDisclaimer.tsx` (`ProviderDisclaimer`) |
| Used listing (web, existing) | «مونترا ليست طرفًا في البيع. افحص القطعة بنفسك قبل الدفع…» | `packages/used-market/components/kit.tsx` (`Disclaimer`) |
| Used safety part (web and both apps) | «قطع الأمان تؤثر مباشرة في سلامة الركاب. لا تركّبها إلا بعد فحصها واعتمادها…», then «راجعت مونترا المستندات المرفوعة فقط…» only when the seller uploaded some, otherwise «لم يرفع البائع شهادة فحص، ولا تضمن مونترا حالة القطعة.» | `packages/used-market/components/kit.tsx` (`SafetyNotice`), `mobile/apps/*/i18n/*/used.ts` |
| Terms section 4 | Montra does not install/maintain; direct deals are between the parties | `frontend-client/app/terms/TermsContent.tsx` |

## Safety-critical used parts

Already supported by the used market (no new setting needed): an admin flags a used category as «قطع أمان» (`UsedCategory.safetyCritical`, used-market admin), and `usedMarket.safetyPolicy` decides:

- `APPROVAL` (default): those listings wait for admin review, an inspection certificate is encouraged, the page shows the safety warning.
- `BLOCK`: those listings are refused.

Recommendation before promotion: flag governor, safety gear (parachute), brakes, door locks, buffers and suspension ropes as safety categories, and consider `BLOCK` until a lawyer approves selling used safety parts.

Open legal questions for counsel: limitation of liability for direct deals; liability for used safety parts; multi-country governing law (terms currently cite Egyptian law).
