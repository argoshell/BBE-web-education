// How readers report problems and suggestions. The site is static (no server of its own to send a message to),
// so feedback goes to the project's issue tracker on GitHub: each link opens one of the forms in
// .github/ISSUE_TEMPLATE with the address of the page the reader is on already filled in. An email link
// serves readers without a GitHub account.

import type { ReactNode, SyntheticEvent } from 'react';

const REPO_URL = 'https://github.com/argoshell/BBE-web-education';
const ISSUES_URL = `${REPO_URL}/issues`;
/** For readers without a GitHub account. */
const EMAIL = 'jasonayoder@gmail.com';

/** The forms in .github/ISSUE_TEMPLATE; each has a field with the id `page`. */
const FORMS = { problem: 'problem.yml', correction: 'correction.yml', idea: 'idea.yml' } as const;
type FeedbackKind = keyof typeof FORMS;

/** The address to put in a report: the page with its settings, or the page alone when that is too long for a link. */
function pageAddress(): string {
  const { href, origin, pathname, hash } = window.location;
  return href.length <= 1500 ? href : `${origin}${pathname}${hash.split('?')[0]}`;
}

/** A new-issue form (without `kind`: the choice between the forms) that names the current page. */
function feedbackUrl(kind?: FeedbackKind): string {
  const query = new URLSearchParams({ page: pageAddress() });
  if (kind) query.set('template', FORMS[kind]);
  return `${REPO_URL}/issues/new${kind ? '' : '/choose'}?${query}`;
}

/** An email to the maintainer that names the current page. */
function mailUrl(): string {
  const page = pageAddress();
  return `mailto:${EMAIL}?subject=${encodeURIComponent('Feedback on the CTRNN site')}&body=${encodeURIComponent(`Page: ${page}\n\n`)}`;
}

function EmailLink({ children }: { children: ReactNode }) {
  const refresh = (e: SyntheticEvent<HTMLAnchorElement>) => { e.currentTarget.href = mailUrl(); };
  return <a href={mailUrl()} onPointerEnter={refresh} onFocus={refresh} onClick={refresh} onContextMenu={refresh}>{children}</a>;
}

/**
 * A link to a feedback form. Lab pages rewrite their address as settings change without re-rendering the
 * header or footer, so the link takes the address again whenever the reader is about to use it.
 */
export function FeedbackLink({ kind, className, children }: { kind?: FeedbackKind; className?: string; children: ReactNode }) {
  const refresh = (e: SyntheticEvent<HTMLAnchorElement>) => { e.currentTarget.href = feedbackUrl(kind); };
  return (
    <a className={className} href={feedbackUrl(kind)} target="_blank" rel="noreferrer"
      onPointerEnter={refresh} onFocus={refresh} onClick={refresh} onAuxClick={refresh} onContextMenu={refresh}>
      {children}
    </a>
  );
}

/** The feedback links with a line on where reports go; shown at the foot of every page and on the About page. */
export function FeedbackLinks() {
  return (
    <>
      <span className="feedback-links">
        <FeedbackLink kind="problem">Report a problem</FeedbackLink>
        <FeedbackLink kind="correction">Correct the science or the text</FeedbackLink>
        <FeedbackLink kind="idea">Suggest an improvement</FeedbackLink>
        <a href={ISSUES_URL} target="_blank" rel="noreferrer">See open issues</a>
      </span>
      <span className="muted">
        Reports are public issues on GitHub (a free account is needed); the form already names this page.
        No account? <EmailLink>Send an email</EmailLink> to {EMAIL} instead.
      </span>
    </>
  );
}

export function FeedbackFooter() {
  return (
    <footer className="app-footer">
      <b>Found a mistake, a bug, or something confusing?</b>
      <FeedbackLinks />
    </footer>
  );
}
