<h1 align="center">📊 SkillScope</h1>
<h3 align="center">Job Market Trend Analysis and In-Demand Skills Identification</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/Pandas-150458?style=for-the-badge&logo=pandas&logoColor=white" />
  <img src="https://img.shields.io/badge/NumPy-013243?style=for-the-badge&logo=numpy&logoColor=white" />
  <img src="https://img.shields.io/badge/SciPy-8CAAE6?style=for-the-badge&logo=scipy&logoColor=white" />
  <img src="https://img.shields.io/badge/MySQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Excel-217346?style=for-the-badge&logo=microsoftexcel&logoColor=white" />
  <img src="https://img.shields.io/badge/Power_BI-F2C811?style=for-the-badge&logo=powerbi&logoColor=black" />
  <img src="https://img.shields.io/badge/Kaggle-20BEFF?style=for-the-badge&logo=kaggle&logoColor=white" />
  <img src="https://img.shields.io/badge/Jupyter-F37626?style=for-the-badge&logo=jupyter&logoColor=white" />
  <img src="https://img.shields.io/badge/Google_AI_Studio-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white" />
  <img src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white" />
</p>

> 🎓 **B.Tech final-year project.** It analyses job-posting data to show which skills employers ask for, how requirements differ by role, experience level and location, and which skills to learn next.

> ⚠️ **Important:** the files in `sample_data/` are **synthetic** (randomly generated) and only test the pipeline. They are **not** real job postings, and no figure from them is a finding of this study. Real results come from the dataset listed under [Dataset](#-dataset).

---

## 📑 Table of contents
[Problem](#-problem) · [Objectives](#-objectives) · [Tech stack](#-tech-stack) · [Architecture](#-architecture) · [Features](#-features) · [Dataset](#-dataset) · [Structure](#-repository-structure) · [How to run](#-setup-and-how-to-run) · [Method](#-method) · [Results](#-results) · [Limitations](#-limitations) · [Future work](#-future-work) · [Author](#-author)

## ❓ Problem
Students and job seekers find it hard to know which technical skills employers request most, how requirements change between entry-level and senior roles, and how opportunities differ by location. Reading job descriptions by hand is slow and subjective. This project turns job-posting data into repeatable, visual insights.

## 🎯 Objectives
- 📥 Obtain a permitted public (or authorized) job-posting dataset and document its source, period and coverage.
- 🧹 Clean and standardize the data with Python (Pandas).
- 🔎 Extract skill mentions with documented rules and measure accuracy on a manually labelled sample.
- 🗄️ Store the data in a relational database and compare postings by role, location, experience level and skill using SQL.
- ✅ Validate the results independently in Excel.
- 📈 Present findings in an interactive dashboard (Power BI and web).

## 🧰 Tech stack
| Icon | Tool | Used for |
|---|---|---|
| 🐍 | **Python** | Cleaning, skill extraction, analysis scripts |
| 🐼 | **Pandas / NumPy** | Data handling and calculations |
| 📉 | **SciPy** | Trend significance test |
| 🗄️ | **MySQL / PostgreSQL** | Relational storage and SQL queries |
| 📗 | **Excel** | Validation with pivot tables and COUNTIFS |
| 📊 | **Power BI** | Interactive dashboard |
| 🌐 | **Google AI Studio** | Web dashboard prototype |
| 🏷️ | **Kaggle** | Job-posting dataset source |
| 📓 | **Jupyter / VS Code** | Development |
| 🔧 | **Git / GitHub** | Version control and hosting |

## 🏗️ Architecture
```
📥 Job-posting dataset (CSV)
        │
🐍 Python / Pandas: cleaning, de-duplication, standardization
        │
🔎 Skill extraction: dictionary + regex, normalization
        │
🗄️ SQL database: job_postings, skills, posting_skills
        │
📗 Excel validation  ───►  📊 Power BI / web dashboard
```

## ✨ Features
- 🧹 **Data cleaning:** missing values, duplicates, HTML removal, title / location / experience standardization.
- 🔎 **Skill extraction:** dictionary matching with aliases ("PowerBI" and "Microsoft Power BI" map to "Power BI").
- 🎯 **Accuracy report:** precision, recall and F1 against hand-labelled postings.
- 🗄️ **SQL analysis:** top skills, skills by role and level, skill pairs, salary by role, monthly volume.
- 📈 **Trend analysis:** emerging, stable and declining skills (needs several months of data).
- 🧭 **Skill-gap analyzer:** which skills to learn next for a chosen role.
- 🖥️ **Dashboard pages:** Overview, Skill Ranking, Role and Experience, Location, Salary, Method and Limitations.

### 🛠️ Skills covered by the extractor
| Category | Skills |
|---|---|
| 💻 Programming | 🐍 Python · 📐 R |
| 🗄️ Database | 🗃️ SQL |
| 📗 Spreadsheet | 📗 Excel |
| 📊 BI tools | 📊 Power BI · 📊 Tableau · 🎨 Data Visualization |
| 🤖 Analytics | 🤖 Machine Learning · 📉 Statistics |
| ⚡ Big data | ⚡ Spark |
| ☁️ Cloud | ☁️ AWS · ☁️ Azure |
| 🗣️ Soft skills | 🗣️ Communication |

## 🗂️ Dataset
| Item | Value |
|---|---|
| Name | [dataset name] |
| Author / source | [author, Kaggle URL] |
| Licence | [licence] |
| Period covered | [start date to end date] |
| Postings after cleaning | [N] |
| Download date | [date] |

The real dataset is **not** stored in this repository. Download it from the source above and place the CSV in `data/`. If column names differ, edit `COLUMN_MAP` at the top of `scripts/01_clean_and_extract.py`.

## 📁 Repository structure
```
.
├── README.md
├── LICENSE
├── requirements.txt
├── .gitignore
├── data/                    # downloaded dataset (not committed)
├── sample_data/             # SYNTHETIC test data
├── scripts/
│   ├── 01_clean_and_extract.py
│   ├── 02_evaluate_extraction.py
│   ├── 03_trend_analysis.py
│   └── 04_skill_gap.py
├── sql/
│   └── 05_schema_and_queries.sql
├── dashboard/               # Power BI file and screenshots
└── report/                  # project paper (PDF)
```

## 🚀 Setup and how to run
Requires Python 3.9+.

```bash
git clone https://github.com/<your-username>/skillscope-job-market-analysis.git
cd skillscope-job-market-analysis
pip install -r requirements.txt
```

**1️⃣ Clean data and extract skills**
```bash
python scripts/01_clean_and_extract.py data/<your_file>.csv sample_data/skills_dictionary.csv output
```

**2️⃣ Measure extraction accuracy** (needs `labels.csv` with `posting_id, skill_name` for about 200 hand-read postings)
```bash
python scripts/02_evaluate_extraction.py output/posting_skills.csv labels.csv
```

**3️⃣ Load into SQL and run the queries**
Open `sql/05_schema_and_queries.sql` in MySQL Workbench, create the tables and import the CSV files (map columns in the import wizard and drop columns the tables don't have, such as `description` and `aliases`).

**4️⃣ Trends and skill gap**
```bash
python scripts/03_trend_analysis.py output/cleaned_postings.csv output/posting_skills.csv output/trends.csv
python scripts/04_skill_gap.py output/cleaned_postings.csv output/posting_skills.csv "Data Analyst" "SQL,Excel"
```
Trends are only meaningful when the data spans about six months or more.

**5️⃣ Excel and dashboard**
Recompute the main counts in Excel and confirm they match SQL. Then connect Power BI or the web dashboard to the output files.

## 🔬 Method
- 🧹 **Cleaning:** empty descriptions removed; duplicates (same title, company, location, description) keep one copy; titles mapped to standard roles; experience grouped into Entry (0 to 2 years), Mid (3 to 5), Senior (6 or more).
- 🔎 **Extraction:** case-insensitive whole-word matching of skills and aliases, with boundary checks so short names don't match inside longer words.
- 📏 **Demand measure:** share of postings in a group that mention a skill.
- 📈 **Trend label:** Emerging or Declining only when the monthly trend is statistically significant (Kendall trend test, p < 0.05), otherwise Stable.
- 💰 **Salary:** compared only where both minimum and maximum exist, and only for groups of at least 30 postings.

## 📊 Results
> 🚧 To be filled with measured results from the real dataset.

| Measure | Value |
|---|---|
| Postings analysed | [ ] |
| Extraction precision / recall / F1 | [ ] / [ ] / [ ] |
| Top 5 skills (share of postings) | [ ] |
| Emerging skills | [ ] |

📸 Dashboard screenshots: `![Overview](dashboard/overview.png)`

## ⚠️ Limitations
- Findings apply only to the chosen dataset's source, period and coverage, not to the whole job market.
- Dictionary-based extraction misses skills not in the dictionary and can produce false matches.
- Postings may list wish-lists of tools that are not all required.
- Many postings have no salary, so salary comparisons are indicative.
- A short collection period cannot separate long-term trends from seasonal hiring.
- Title-to-role mapping and experience thresholds are judgement calls.

## 🔮 Future work
- 🤖 Learned skill extraction (for example a BERT-based tagger).
- 🧩 Topic modelling to group postings into role families.
- 📈 Time-series forecasting of skill demand.
- 🎓 Personalized learning paths and job recommendations.
- 🔄 Automated data refresh and multi-region comparison.

## 👤 Author
**Santhosh**
🏫 Department of [department], [college / university]
👨‍🏫 Project guide: [guide name]
📧 Contact: [email or LinkedIn]

## 📜 Licence and acknowledgments
Code: [MIT or other licence, see `LICENSE`]. Dataset: see its own licence at the source above. 🙏 Thanks to the dataset providers and the project guide.
