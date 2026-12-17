# Shark Academy OS — workbook audit and mapping

Source: `shark database.xlsx`, one visible worksheet (`Feuille 1`). The local read examined all 17 columns and 31 populated records after the header. The workbook uses the Excel 1900 date system and has no worksheet formulas. Counts below exclude the header.

| Column | Field | Populated | Proposed destination and treatment |
| --- | --- | ---: | --- |
| A | Unlabeled initials-like identifier | 31 | Review as a source hint only. Unique in this snapshot, but stability and ownership are unconfirmed. |
| B | Prénom | 31 | Combine with surname for `swimmers.display_name` after review. Preserve spelling and accents. |
| C | Nom | 30 | Hold the incomplete identity for review. |
| D | Age | 27 | Quality check only. Establish the reference date before comparing against birth dates. |
| E | Parent | 24 | Candidate guardian contact in a new admin-only table. |
| F | Numéro | 24 | Candidate contact numbers. 21 cells have eight digits and three have 16 digits after removing separators. Validate each number and confirm the country context. |
| G | Date de naissance | 27 | 26 Excel serials and one text value. Convert known serials using cell styles and workbook epoch. Review the text value. Store in a restricted swimmer-details table when approved. |
| H | Formule | 31 | Map 60, 70, 80 and 90 to the corresponding monthly TND price and preserve the source value. Unknown values require review. |
| I | Certificat | 5 | Five `X` marks mean received. Blanks mean unknown. |
| J | Extrait | 5 | Five `X` marks mean received. Blanks mean unknown. Confirm the approved document label for Extrait. |
| K | Juin | 29 | 6 P, 23 dashes. |
| L | Juillet | 29 | 13 P, 16 dashes. |
| M | Aout | 29 | 11 P, 2 A, 16 dashes. |
| N | Septembre | 20 | 15 P, 4 A, 1 dash. |
| O | octobre | 29 | 17 P, 11 A, 1 dash. |
| P | Novembre | 31 | 15 P, 3 NP, 13 dashes. |
| Q | Date début | 8 | Eight numeric cells with date formats. Map to subscription start date. A blank means unknown. |

June–November use the owner-confirmed billing year 2026. Each monthly observation still requires a reviewed subscription and approval before apply. P = paid, A = pending, NP = unpaid, dash = unknown and blank = SQL NULL. Preserve the original token alongside the effective status. These observations establish neither transaction amounts nor dates or methods. The dataset has no explicit guardian email, group, skill level, session, attendance date, payment amount, payment date, or verified guardian relationship.

Aggregate duplicate checks found no exact duplicate normalized full names, full-name and birth-date pairs, parent-name strings or complete phone digit strings. These checks do not establish unique identities. Review approximate name matches, individual phone tokens, shared household numbers and potential existing database matches in an authorized environment. A row provides a candidate swimmer–guardian association only. Seven rows lack a parent name, number or both.

Only aggregate counts and schema labels appear in this audit. No source rows, contact values or initials are included.
