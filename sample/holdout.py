"""Held-out evaluation set: 30 requirements from a different domain (an e-commerce
returns and refunds service), written and labelled after the rules were frozen.
Used only to measure accuracy; the rules were not tuned on it.
Run: python sample/holdout.py
"""
import csv
import json
from pathlib import Path

OUT = Path(__file__).parent

HOLDOUT = [
    ("RET-001", "The customer shall be able to start a return from the order history page within 30 days of delivery.", "Functional", []),
    ("RET-002", "The returns page should load fast on mobile devices.", "Non-functional", ["VAGUE", "WEAK_MODAL", "NO_MEASURE"]),
    ("RET-003", "Refunds shall be issued to the original payment method.", "Business rule", ["PASSIVE"]),
    ("RET-004", "The system shall issue the refund within 5 business days of the warehouse confirming receipt.", "Business rule", []),
    ("RET-005", "The system shall issue the refund within 14 days of the warehouse confirming receipt.", "Business rule", []),
    ("RET-006", "The system shall generate a prepaid return label and email it to the customer.", "Functional", ["MULTIPLE"]),
    ("RET-007", "The return reasons list shall include damaged, wrong item, not as described, changed mind, etc.", "Functional", ["OPEN_ENDED"]),
    ("RET-008", "The restocking fee for opened electronics is TBC.", "Business rule", ["TBD"]),
    ("RET-009", "The customer may attach photos of a damaged item.", "Functional", ["WEAK_MODAL"]),
    ("RET-010", "The system shall accept up to 5 photos per return, each no larger than 8 MB.", "Functional", []),
    ("RET-011", "The service shall be highly available.", "Non-functional", ["VAGUE", "NO_MEASURE"]),
    ("RET-012", "The service shall be available 99.9% of the time per month.", "Non-functional", []),
    ("RET-013", "Where possible, the system shall suggest an exchange instead of a refund.", "Functional", ["ESCAPE"]),
    ("RET-014", "The customer service agent shall be able to override the return window for VIP customers and record the reason.", "Functional", ["MULTIPLE"]),
    ("RET-015", "The system shall show a red Return button next to each eligible item.", "Functional", ["DESIGN"]),
    ("RET-016", "Personal data in return records shall be protected.", "Non-functional", ["PASSIVE", "VAGUE", "NO_MEASURE"]),
    ("RET-017", "The system shall delete photos attached to a return 90 days after the refund is completed.", "Non-functional", []),
    ("RET-018", "The system shall notify the customer by email when the refund is issued.", "Functional", []),
    ("RET-019", "The system shall calculate the refund amount, deduct any restocking fee and post the credit note to the finance system.", "Functional", ["MULTIPLE"]),
    ("RET-020", "The system shall block returns for items marked final sale.", "Business rule", []),
    ("RET-021", "Returns analytics shall provide useful insights to the category team.", "Functional", ["VAGUE", "PASSIVE"]),
    ("RET-022", "The system shall handle a reasonable number of returns during peak season.", "Non-functional", ["VAGUE", "NO_MEASURE"]),
    ("RET-023", "The system shall process 10,000 return requests per hour during peak season with 95% completed within 2 seconds.", "Non-functional", []),
    ("RET-024", "The system shall always refund shipping costs when the item arrived damaged.", "Business rule", ["UNIVERSAL"]),
    ("RET-025", "The warehouse operator shall record the item condition as new, opened or damaged when the parcel is scanned.", "Functional", []),
    ("RET-026", "The system should try to detect customers who abuse the returns policy.", "Functional", ["WEAK_MODAL", "ESCAPE", "VAGUE"]),
    ("RET-027", "The system shall support returns in English and Arabic.", "Functional", []),
    ("RET-028", "The customer shall receive an SMS and an email with the return reference number.", "Functional", []),
    ("RET-029", "The system shall flag accounts with more than 6 returns in 90 days for fraud review.", "Business rule", []),
    ("RET-030", "Refund status shall be updated in real time.", "Functional", ["PASSIVE", "VAGUE"]),
]

with open(OUT / "holdout_requirements.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["Requirement ID", "Description", "Category"])
    w.writerows([h[:3] for h in HOLDOUT])
(OUT / "holdout_labels.json").write_text(json.dumps({
    "issues": {h[0]: h[3] for h in HOLDOUT},
    "conflicts": [["RET-004", "RET-005"]],
    "duplicates": [],
}, indent=2), encoding="utf-8")
print(len(HOLDOUT), "held-out requirements")
