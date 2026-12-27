# SkillScope: Job Market Trend Analysis and In-Demand Skills Identification

An interactive web analytics dashboard that turns raw job-posting CSVs into cleaned datasets, extracted skill pairs, demand trends, skill-gap diagnostics, salary benchmarks, and a 3-month learning roadmap — all executed reproducibly in the browser alongside the project's Python, SQL, Excel, and Power BI pipeline.

> **Important data notice:** The bundled `public/data/job_postings_raw.csv` (2,060 rows) is a **synthetic sample dataset** built purely for testing and demonstration. Never report numbers from the sample dataset as real-world study findings. Replace it with a real, licensed Kaggle dataset using the Column Mapper on the **Method & Limits** page to remove the "Sample (synthetic) data" badge.

## Features

- **Overview & Ask the Data:** KPI cards (total postings, distinct skills, roles, locations, salary coverage %), monthly posting volume, experience-level donut, top 5 skills, and a deterministic **Ask the Data** question box that parses role, city, and level strictly from the loaded CSV.
- **Skill Ranking & Side-by-Side Comparison Drawer:** Ranked skill share bars with category filtering, monthly sparklines, role shares, co-occurring pairs, and a slide-over drawer comparing monthly demand growth and disclosed salary ranges for any two skills.
- **Role & Experience:** Role × experience-level matrix, skill share by Entry (0–2 yrs) / Mid (3–5 yrs) / Senior (6+ yrs), and "what to learn first" recommendations.
- **Location:** Postings ranked by city/state with a skill selector filter.
- **Salary Benchmarks:** Average annual midpoint (INR LPA) calculated only where both `salary_min` and `salary_max` exist, with a `"Low sample size: indicative only"` warning under 30 postings (`HAVING COUNT(*) >= 30`).
- **My Skill Gap:** Select a target role and known skills to see your 50%+ posting match ring, ranked "Best skills to learn next" unlock counts, and a plain-English summary.
- **Skill Trends:** Multi-line monthly share chart (up to 5 skills) plus an OLS regression slope table that marks skills **Emerging** or **Declining** only when statistically significant (`p < 0.05`) across at least 6 months (otherwise **Stable**).
- **Skill Bundles:** Co-occurrence heatmap matrix, top 15 pairs ranked by postings and by **lift**, example roles per pair, and recommended 3-skill bundles per role.
- **Learning Roadmap:** Role- and level-specific 3-month plan (Month 1 top 3 skills, Month 2 next 3, Month 3 projects & soft skills) with editable resource links, editable hours, and progress checkboxes saved in `localStorage`.
- **Method & Limitations:** 6-stage pipeline diagram, Dataset Facts table (source, licence, period, postings, salary coverage), editable Precision/Recall/F1 accuracy fields (or auto-calculated from an uploaded `labels.csv` / `groundtruth.csv`), CSV Column Mapper for swapping in real data, Table IV preprocessing audit, whole-word regex guards (`MySQL` ≠ `SQL`, `HTML` ≠ `ML`), and explicit study limitations.

## Suggested Repository Structure

```text
├── public/
│   ├── data/
│   │   ├── job_postings_raw.csv        # Sample synthetic raw postings (replace with real CSV)
│   │   └── skills_dictionary.csv       # 13-skill dictionary with '|' separated aliases
│   └── assets/aistudio/                # Attached project PDFs
├── src/
│   ├── components/                     # Shell, AskTheDataCard, SkillComparisonDrawer, Tooltip
│   ├── utils/                          # etlPipeline.ts, advancedAnalytics.ts, skillComparison.ts
│   ├── views/                          # All 10 dashboard pages
│   ├── types.ts
│   └── App.tsx
├── scripts/                            # Offline pipeline scripts (user-provided)
│   ├── 01_clean_and_extract.py
│   ├── 02_evaluate_extraction.py
│   ├── 03_trend_analysis.py
│   └── 04_skill_gap.py
├── sql/
│   └── 05_schema_and_queries.sql       # MySQL / PostgreSQL schema + Queries 1–5
├── dashboard/                          # Power BI / exported visuals
└── report/                             # Final-year paper & slides
```

## Running the Offline Pipeline (Steps 01–05)

1. Download a real, permitted job-posting dataset (e.g., from Kaggle) and record its name, author, URL, licence, and download date.
2. Run `python scripts/01_clean_and_extract.py` (update `COLUMN_MAP` if headers differ) and record preprocessing counts in Table IV.
3. Hand-label ~200 random postings in `labels.csv` (`posting_id, skill_name`) and run `python scripts/02_evaluate_extraction.py` to populate Precision, Recall, and F1 in Table VI.
4. Load cleaned tables into MySQL/PostgreSQL with `sql/05_schema_and_queries.sql` and cross-check totals against Excel pivot tables (Table VII).
5. Run `python scripts/03_trend_analysis.py` (when data spans 6+ months) and `python scripts/04_skill_gap.py`.
6. Upload your real CSV via **Method & Limits → Swap In Real Dataset CSV** in the web dashboard and map columns to remove the sample badge.

## Dataset Source & Licence

- **Current bundled file:** Synthetic sample dataset (`job_postings_raw.csv`, 2,060 raw → 1,975 clean postings, Jan–Dec 2024) — *testing only, no real study findings*.
- **Target real dataset:** `[Dataset name] — [Author / URL] — [Licence] — [Download date]`

## Screenshots

- `[Overview screenshot placeholder]`
- `[Skill Ranking & Comparison Drawer screenshot placeholder]`
- `[My Skill Gap screenshot placeholder]`
- `[Skill Trends screenshot placeholder]`
- `[Skill Bundles screenshot placeholder]`
- `[Learning Roadmap screenshot placeholder]`
- `[Method & Limitations screenshot placeholder]`

## Limitations

- **Dataset coverage:** Findings apply strictly to the loaded CSV source, period, and locations.
- **Dictionary-based extraction:** Tools absent from `skills_dictionary.csv` are not detected.
- **Requirement inflation:** Mention frequency in job ads does not guarantee mandatory day-to-day usage.
- **Salary gaps:** Blank pay ranges are excluded rather than imputed; groups with `< 30` disclosed salaries are indicative only.
- **Short time period:** Seasonal or short windows cannot establish long-term hiring trends.

## Author

- **Name:** `[Your Name]`
- **Department / Institution:** `[Department of Computer Science and Engineering, College / University]`
- **Guide:** `[Guide Name]`
