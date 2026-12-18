# Security Policy

CodeAI welcomes reports of vulnerabilities, privacy issues, and exposed data.
Email **security@code.org** to report an issue privately. Our Bugcrowd queue
is closed. We cannot offer bounties for new reports at this time. If a paid
program opens again, we’ll post its reporting instructions here.

The [Vulnerability Disclosure Policy](https://code.org/security) governs
authorized research, disclosure, and safe harbor. This guide lists the
testing environment and explains how to prepare a report.

## Reporting a vulnerability

Email security@code.org. Do not open a public issue, discussion or pull
request for a vulnerability, and do not discuss it in public before it is
resolved.

Include as much of the following as you can:

- the affected target and URL, or the file and line in this repository;
- a description of the vulnerability and its potential impact;
- clear reproduction steps and a minimal proof of concept;
- the date and environment in which you tested;
- relevant screenshots, logs, or request and response details.

The more detail you give, the faster we can triage and fix the issue. If
you are unsure whether your research is within this policy, email
security@code.org before going further.

## Scope

You may report a suspected vulnerability in any CodeAI-owned or operated
asset. The hosted research environment has two in-scope targets:

- `adhoc-bugcrowd.cdn-code.org`
- `adhoc-bugcrowd-studio.cdn-code.org`

Testing any other hosted target requires our prior written authorization.
This includes production sites. The engagement explicitly excludes
`hourofcode.com` and `advocacy.code.org`. Report issues in third-party
systems to their owners. For local research, see the
[setup instructions](SETUP.md).

## Using the test environment

Use separate test accounts for teacher and student roles and use synthetic
classroom data. The Bugcrowd engagement used `@bugcrowdninja.com` addresses
for test accounts. If you need a test account or are unsure which address
to use, email security@code.org before starting. Keep request volume low.
The environment may be unavailable for 15–25 minutes during updates.

Check the hostname when following links. Some course catalog links lead to
production. Federated sign-in is unavailable in the test environment, and
Web Lab’s published visitor view is unavailable there.

### Classroom walkthroughs

- [Students](https://drive.google.com/file/d/1FbOgFfxeqlNlzLc_6ecPoJjBUF3IszU-/view) create projects and can join a teacher’s section.
- [Teachers and sections](https://drive.google.com/file/d/18u6Djnc4_nYcPejmIN75B40Je7WCPvOk/view) shows how teachers assign work and create classroom accounts. Students can use [picture or word logins](https://drive.google.com/file/d/1Rp-UYzx8ePXoB2U5txq9sMOat1O1M3f1/view).
- The [course catalog walkthrough](https://drive.google.com/file/d/1eeGSc08ATwL7EvUlKJDVi5bXuuLvngOO/view) explains how to find curriculum in the test environment.

### Projects and labs

Students can create and share projects. A shared project has a visitor view.
Remixing creates a separate project. Curriculum levels also save student
work and have different sharing behavior. These walkthroughs introduce
the project types:

- [Block-based labs](https://drive.google.com/file/d/1lfOVZoXkwsdRqSvxm6SNukIS6_grGJqU/view)
- [App Lab](https://drive.google.com/file/d/15Nb71v2cxU1lOFYX4SZetZFxXNpLTfaF/view) and [Game Lab](https://drive.google.com/file/d/1c6584V5b3S0xLl9TyksDyfJWuWZv4iBF/view)
- [Web Lab](https://drive.google.com/file/d/1pnK6I3zsZAm4PvKbsBwdagVur3dIIoOz/view) and [Python Lab](https://code.org/en-US/tools/python-lab)

## What we ask of you

- Report vulnerabilities to us promptly.
- Do not violate anyone's privacy, disrupt our services, destroy data, or
  degrade the experience of students, teachers or other users.
- Use only accounts you own, or accounts whose owner has given you
  explicit permission. Students are minors; never use or target their
  accounts.
- If you reach data that is not yours, access only the minimum needed to
  demonstrate the issue. Stop and report immediately if you encounter
  personal information, student project data, or other users' data.
- Do not test where testing could cause disruption or data loss, and do
  not use denial of service, spam, social engineering or physical attacks.
- Give us at least 180 days from your initial report to resolve the issue
  before any public disclosure.
- Do not engage in extortion.

## What you can expect from us

- We will respond to your report and work with you to understand and
  validate it.
- We will try to keep you informed as we review it.
- We will work to fix confirmed vulnerabilities in a timely manner.
- We extend Safe Harbor to research conducted under this policy, as set out
  at https://code.org/security: we will not pursue legal action for
  good-faith research that follows it.
