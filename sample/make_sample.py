"""Writes the labelled sample project: a digital personal-loan portal for a bank.

requirements.csv, stories.csv and tests.csv look like typical exports from a BRD
spreadsheet, Jira and a test-management tool. labels.json records, for every item,
which problems a careful reviewer would raise. The issues were planted on purpose
so the checker's accuracy can be measured. Run: python sample/make_sample.py
"""
import csv
import json
from pathlib import Path

OUT = Path(__file__).parent

# (id, text, type, priority, owner, expected issues)
REQS = [
    ("REQ-001", "The system shall allow an applicant to submit a personal loan application online with amount, tenure, monthly income and employer name.", "Functional", "Must", "Retail Lending", []),
    ("REQ-002", "The system shall calculate the monthly instalment using the reducing-balance method and display it before submission.", "Functional", "Must", "Retail Lending", ["MULTIPLE"]),
    ("REQ-003", "The application form should be easy to use.", "Non-functional", "Should", "Digital Channels", ["VAGUE", "WEAK_MODAL", "NO_MEASURE"]),
    ("REQ-004", "The portal shall respond quickly to user actions.", "Non-functional", "Should", "Digital Channels", ["VAGUE", "NO_MEASURE"]),
    ("REQ-005", "The portal shall return the eligibility result within 3 seconds for 95% of requests at 500 concurrent users.", "Non-functional", "Must", "Digital Channels", []),
    ("REQ-006", "The portal shall return the eligibility result within 10 seconds for 95% of requests.", "Non-functional", "Should", "Risk", []),
    ("REQ-007", "Uploaded documents shall be encrypted.", "Non-functional", "Must", "Information Security", ["PASSIVE", "NO_MEASURE"]),
    ("REQ-008", "The system shall store uploaded documents encrypted with AES-256 at rest and TLS 1.2 or higher in transit.", "Non-functional", "Must", "Information Security", []),
    ("REQ-009", "The system shall verify the applicant's Emirates ID with the government identity service before the application is submitted.", "Functional", "Must", "Compliance", []),
    ("REQ-010", "The system shall lock the applicant's account after 5 failed login attempts.", "Functional", "Must", "Information Security", []),
    ("REQ-011", "Credit score thresholds for automatic approval are TBD.", "Business rule", "Must", "Risk", ["TBD"]),
    ("REQ-012", "The loan officer shall be able to approve or reject an application, add a comment and request additional documents.", "Functional", "Must", "Operations", ["MULTIPLE"]),
    ("REQ-013", "The system shall send an SMS and an email to the applicant when the application status changes.", "Functional", "Should", "Digital Channels", []),
    ("REQ-014", "The system shall support various document formats, etc.", "Functional", "Should", "Operations", ["VAGUE", "OPEN_ENDED"]),
    ("REQ-015", "The system shall accept PDF, JPG and PNG documents up to 10 MB each.", "Functional", "Must", "Operations", []),
    ("REQ-016", "If possible, the system shall pre-fill the employer name from the applicant's previous applications.", "Functional", "Could", "Digital Channels", ["ESCAPE"]),
    ("REQ-017", "The system shall be available 99.5% of the time each calendar month, excluding planned maintenance announced 48 hours in advance.", "Non-functional", "Must", "IT Operations", []),
    ("REQ-018", "The system must be highly reliable.", "Non-functional", "Must", "IT Operations", ["VAGUE", "NO_MEASURE"]),
    ("REQ-019", "The system shall calculate the debt burden ratio as total monthly debt payments divided by monthly income.", "Business rule", "Must", "Risk", []),
    ("REQ-020", "The system shall reject applications where the debt burden ratio exceeds 50%.", "Business rule", "Must", "Risk", []),
    ("REQ-021", "The system shall reject applications where the debt burden ratio exceeds 40%.", "Business rule", "Must", "Retail Lending", []),
    ("REQ-022", "The applicant shall be able to save a draft application and resume it within 30 days.", "Functional", "Should", "Digital Channels", []),
    ("REQ-023", "The system shall allow applicants to save a draft application and resume it within 30 days of starting.", "Functional", "Should", "Retail Lending", []),
    ("REQ-024", "Notifications shall be sent in a timely manner.", "Functional", "Should", "Digital Channels", ["PASSIVE", "VAGUE"]),
    ("REQ-025", "The system shall display a green Submit button at the bottom of the form.", "Functional", "Could", "Digital Channels", ["DESIGN"]),
    ("REQ-026", "The system shall always validate mandatory fields before submission.", "Functional", "Must", "Digital Channels", ["UNIVERSAL"]),
    ("REQ-027", "The system shall generate a loan offer letter in PDF within 1 minute of approval.", "Functional", "Must", "Operations", []),
    ("REQ-028", "The applicant may download the offer letter.", "Functional", "Should", "Digital Channels", ["WEAK_MODAL"]),
    ("REQ-029", "The system shall keep an audit log of every status change with user, timestamp, old status and new status for 7 years.", "Non-functional", "Must", "Compliance", []),
    ("REQ-030", "The system shall integrate with the core banking system to create the loan account and disburse the funds to the applicant's account, and shall notify the applicant by SMS, and shall update the CRM record, and shall generate the welcome pack.", "Functional", "Must", "Operations", ["MULTIPLE", "TOO_LONG"]),
    ("REQ-031", "The system shall support up to 2,000 concurrent applicants with a median page load under 1.5 seconds.", "Non-functional", "Must", "IT Operations", []),
    ("REQ-032", "The system shall meet WCAG 2.1 AA accessibility guidelines on all pages.", "Non-functional", "Should", "Digital Channels", []),
    ("REQ-033", "The system shall mask all but the last 4 digits of the Emirates ID on screens and in exports.", "Non-functional", "Must", "Compliance", []),
    ("REQ-034", "The dashboard shall show relevant metrics to managers in real time.", "Functional", "Should", "Operations", ["VAGUE"]),
    ("REQ-035", "The system shall send a reminder to applicants who have not uploaded all required documents within 3 days of starting an application.", "Functional", "Should", "Operations", []),
    ("REQ-036", "The system shall calculate the applicant's maximum loan amount and display it on the eligibility screen and send it by email.", "Functional", "Should", "Retail Lending", ["MULTIPLE"]),
    ("REQ-037", "Rejected applicants should receive the reason for rejection.", "Functional", "Must", "Compliance", ["WEAK_MODAL"]),
    ("REQ-038", "The system shall prevent an applicant from having more than 1 open application at a time.", "Business rule", "Must", "Risk", []),
    ("REQ-039", "Interest rates shall be configurable by the product team without a code release.", "Functional", "Should", "Retail Lending", []),
    ("REQ-040", "The system shall export the daily applications report to Excel and/or CSV at 07:00 every working day.", "Functional", "Could", "Operations", ["MULTIPLE"]),
    ("REQ-041", "Fraud checks shall be performed as required.", "Non-functional", "Must", "Fraud", ["PASSIVE", "ESCAPE"]),
    ("REQ-042", "The system shall never approve an application automatically when the fraud score is above 700.", "Business rule", "Must", "Fraud", []),
]

# (id, story, acceptance criteria, links, expected issues)
STORIES = [
    ("US-001", "As an applicant, I want to apply for a personal loan online, so that I don't need to visit a branch.", "Given I am logged in, when I complete all required fields and submit, then I receive an application reference number.", "REQ-001", []),
    ("US-002", "As an applicant, I want to see my monthly instalment before I submit, so that I know what I can afford.", "Given I enter amount and tenure, when I review my application, then the monthly instalment is shown.", "REQ-002, REQ-019", []),
    ("US-003", "As an applicant, I want to know quickly whether I am eligible, so that I don't waste time on a full application.", "Given I enter income and employer, when I request an eligibility check, then I see eligible or not eligible.", "REQ-005, REQ-006", ["VAGUE"]),
    ("US-004", "As an applicant, I want to upload my salary certificate and bank statements, so that the bank can verify my income.", "Given a PDF under 10 MB, when I upload it, then it appears in my document list.", "REQ-015, REQ-008, REQ-014", []),
    ("US-005", "As an applicant, I want to verify my identity with my Emirates ID, so that my application is trusted.", "Given a valid Emirates ID, when I submit it, then the identity service confirms it.", "REQ-009, REQ-033", []),
    ("US-006", "As a loan officer, I want to approve or reject applications with a comment, so that every decision is recorded.", "Given an application in review, when I approve or reject it, then a comment is mandatory and saved.", "REQ-012, REQ-029", []),
    ("US-007", "As an applicant, I want SMS and email updates when my application status changes.", "Given my status changes, when the change is saved, then I receive an SMS and an email.", "REQ-013, REQ-024", ["STORY_FORMAT"]),
    ("US-008", "As an applicant, I want to save a draft and come back later, so that I can collect my documents first.", "", "REQ-022, REQ-023", ["NO_AC"]),
    ("US-009", "As a risk analyst, I want applications above the debt burden limit rejected automatically, so that we follow the central bank rule.", "Given a debt burden ratio above the limit, when the application is assessed, then it is rejected with the reason.", "REQ-020, REQ-021", []),
    ("US-010", "As an applicant, I want to download my offer letter, so that I can sign it.", "Given an approved application, when I open it, then I can download the offer letter as a PDF.", "REQ-027, REQ-028", []),
    ("US-011", "As an operations manager, I want a dashboard of daily applications, so that I can plan staffing.", "", "REQ-034, REQ-040", ["NO_AC"]),
    ("US-012", "As an applicant, I want reminders about missing documents, so that my application is not delayed.", "Given a document is missing for 3 days, when the daily job runs, then I receive a reminder.", "REQ-035", []),
    ("US-013", "As a compliance officer, I want every status change logged, so that we pass audits.", "Given any status change, when it is saved, then the log records user, time, old and new status.", "REQ-029", []),
    ("US-014", "As a product manager, I want to change interest rates without a release, so that we can respond to the market.", "Given I have the product role, when I update a rate, then new applications use it immediately.", "REQ-039", []),
    ("US-015", "As a fraud analyst, I want high-risk applications held for review, so that we do not approve fraud.", "Given a fraud score above 700, when the application is assessed, then it is routed to manual review.", "REQ-041, REQ-042", []),
    ("US-016", "As an applicant, I want to know why I was rejected, so that I can improve my next application.", "", "REQ-037", ["NO_AC"]),
    ("US-017", "Pre-fill employer details from previous applications.", "Given a returning applicant, when they start a new application, then the employer name is pre-filled.", "REQ-016", ["STORY_FORMAT"]),
    ("US-018", "As a marketing manager, I want a promotional banner on the application form, so that we can cross-sell credit cards.", "Given the form is open, when it loads, then the current promotion banner is shown.", "", []),
    ("US-019", "As an applicant who uses a screen reader, I want the portal to work with assistive technology, so that I can apply independently.", "Given a screen reader, when I complete the form, then every field and error is announced.", "REQ-032", []),
    ("US-020", "As an operations manager, I want the loan account created in core banking automatically, so that funds are disbursed without re-keying.", "Given an approved and signed offer, when the officer confirms, then the account is created and funded.", "REQ-030", []),
]

# (id, title, steps, expected, covers)
TESTS = [
    ("TC-001", "Submit a complete loan application", "Log in; fill all fields; submit", "Reference number shown", "US-001"),
    ("TC-002", "Instalment shown before submission", "Enter 100,000 AED over 48 months; open review", "Instalment matches reducing-balance formula", "REQ-002"),
    ("TC-003", "Debt burden ratio calculation", "Enter income 20,000 and debts 6,000", "Ratio shown as 30%", "REQ-019"),
    ("TC-004", "Eligibility response time under load", "Run 500 concurrent eligibility checks", "95% return within 3 seconds", "REQ-005"),
    ("TC-005", "Upload allowed document types", "Upload PDF, JPG and PNG files under 10 MB", "All accepted", "REQ-015"),
    ("TC-006", "Reject oversized document", "Upload a 12 MB PDF", "Upload rejected with size message", "REQ-015"),
    ("TC-007", "Documents encrypted at rest", "Inspect storage for an uploaded file", "File stored with AES-256", "REQ-008"),
    ("TC-008", "Emirates ID verification succeeds", "Submit a valid Emirates ID", "Identity service returns verified", "REQ-009"),
    ("TC-009", "Officer approves with comment", "Open application; approve with comment", "Status Approved; comment saved", "REQ-012"),
    ("TC-010", "Officer rejects and requests documents", "Reject with comment; request payslip", "Status Rejected; request sent", "REQ-012"),
    ("TC-011", "Status change sends SMS and email", "Change status to Under Review", "Applicant receives SMS and email", "REQ-013"),
    ("TC-012", "Resume a saved draft", "Save draft; return after 10 days", "Draft opens with saved data", "US-008"),
    ("TC-013", "Reject application above debt burden limit", "Enter ratio of 55%", "Application rejected", "REQ-020"),
    ("TC-014", "Offer letter generated after approval", "Approve application; wait", "PDF offer letter within 1 minute", "REQ-027"),
    ("TC-015", "Download offer letter", "Open approved application; download", "PDF downloads", "REQ-028"),
    ("TC-016", "Monthly availability report", "Review monitoring for the month", "Availability at least 99.5%", "REQ-017"),
    ("TC-017", "2,000 concurrent applicants load test", "Ramp to 2,000 users", "Median page load under 1.5 s", "REQ-031"),
    ("TC-018", "Accessibility audit", "Run WCAG 2.1 AA audit on all pages", "No AA failures", "REQ-032"),
    ("TC-019", "Missing-document reminder", "Start application; upload nothing for 3 days", "Reminder sent on day 3", "REQ-035"),
    ("TC-020", "Audit log entry on status change", "Approve an application", "Log has user, time, old and new status", "REQ-029"),
    ("TC-021", "Change interest rate without release", "Update rate in admin", "New applications use new rate", "REQ-039"),
    ("TC-022", "Fraud check runs on submission", "Submit application", "Fraud score recorded", "REQ-041"),
    ("TC-023", "Core banking account creation", "Confirm signed offer", "Account created and funded", "REQ-030"),
    ("TC-024", "Maximum loan amount shown and emailed", "Run eligibility", "Amount on screen and in email", "REQ-036"),
    ("TC-025", "Rejection reason shown to applicant", "Reject an application", "Reason visible to applicant", "US-016"),
    ("TC-026", "Daily report export", "Wait for 07:00 job", "Report file produced", "REQ-040"),
    ("TC-027", "Dashboard shows daily metrics", "Open dashboard", "Today's applications shown", "REQ-034"),
    ("TC-028", "Mandatory field validation", "Submit with empty income", "Validation error shown", "REQ-099"),
    ("TC-029", "Lock account after five failed logins", "Enter a wrong password 5 times", "Account locked; unlock email sent", ""),
    ("TC-030", "Promotional banner displays", "Open the form", "Banner shown", "US-018"),
    ("TC-031", "Uploads use TLS 1.2 or higher", "Inspect upload traffic", "TLS 1.2+ negotiated", "REQ-008"),
    ("TC-032", "Supported document formats", "Upload a DOCX file", "Rejected with list of allowed formats", "REQ-014"),
    ("TC-033", "Portal responsiveness", "Click through the form", "Pages respond", "REQ-004"),
    ("TC-034", "Eligibility result within 10 seconds", "Run a single eligibility check", "Result within 10 seconds", "REQ-006"),
    ("TC-035", "Notification timing", "Change status", "SMS received", "REQ-024"),
]

LABELS = {
    "issues": {**{r[0]: r[5] for r in REQS}, **{s[0]: s[4] for s in STORIES}},
    "conflicts": [["REQ-005", "REQ-006"], ["REQ-020", "REQ-021"]],
    "duplicates": [["REQ-022", "REQ-023"]],
    "untested": ["REQ-003", "REQ-007", "REQ-010", "REQ-011", "REQ-016", "REQ-018", "REQ-021", "REQ-025", "REQ-026", "REQ-033", "REQ-038", "REQ-042"],
    "orphan_stories": ["US-018"],
    "orphan_tests": ["TC-028", "TC-029", "TC-030"],
    "broken_links": [["TC-028", "REQ-099"]],
    "expected_suggestions": [["REQ-010", "TC-029"]],
}


def write(name, header, rows):
    with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(header)
        w.writerows(rows)


write("requirements.csv", ["ID", "Requirement", "Type", "Priority", "Owner"], [r[:5] for r in REQS])
write("stories.csv", ["Issue key", "Summary", "Acceptance Criteria", "Linked requirements"], [s[:4] for s in STORIES])
write("tests.csv", ["Test ID", "Test case", "Steps", "Expected result", "Covers"], TESTS)
(OUT / "labels.json").write_text(json.dumps(LABELS, indent=2), encoding="utf-8")
data = {k: (OUT / f"{k}.csv").read_text(encoding="utf-8") for k in ("requirements", "stories", "tests")}
(OUT / "sample-data.js").write_text("// Generated by sample/make_sample.py; embedded so the demo works offline.\nwindow.REQLENS_SAMPLE = "
                                    + json.dumps(data, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
print(len(REQS), "requirements,", len(STORIES), "stories,", len(TESTS), "tests")
