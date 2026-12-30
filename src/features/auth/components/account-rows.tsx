"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, KeyRound, LoaderCircle, Mail, Trash2, UserRound } from "lucide-react";
import { primary, secondary } from "@/components/buttons";
import { Problem, Window } from "@/components/window";
import { authClient } from "@/lib/auth-client";
import { MAX_USER_NAME_LENGTH } from "@/lib/utils";
import { listOf, type Kept } from "./account-parts";
import { AuthField, AuthFields, GoogleLogo, NO_GOOGLE, type GoogleState } from "./auth-form-parts";
import { NewPassword } from "./sign-up-form";
import { useSaving, wrongIn } from "./use-saving";

interface Opens {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

const small = `${secondary} shrink-0 disabled:cursor-wait disabled:opacity-60`;
const Busy = () => <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />;

// What something is now, and one button to change it.
function Row({ icon, title, value, action, children }: { icon: ReactNode; title: string; value: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex items-center gap-4">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--well) text-muted-foreground max-sm:hidden [&_svg]:size-4.5">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{title}</h3>
          <div className="mt-0.5 leading-5 wrap-anywhere text-muted-foreground">{value}</div>
        </div>
        {action}
      </div>
      {children && <div className="mt-4 flex flex-col gap-3 sm:pl-14">{children}</div>}
    </div>
  );
}

function Change({ label, onOpen, children = "Change" }: { label: string; onOpen: () => void; children?: ReactNode }) {
  return <button type="button" aria-label={label} onClick={onOpen} className={small}>{children}</button>;
}

// The fields a row opens with, and its two buttons.
function RowForm({
  label,
  save,
  busy,
  problem,
  onSubmit,
  onClose,
  children,
}: {
  label: string;
  save: string;
  busy: boolean;
  problem: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    // A password must never end up in the address.
    <form
      method="post"
      aria-label={label}
      onSubmit={onSubmit}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="max-w-104 space-y-4">
      {children}
      {problem && <Problem>{problem}</Problem>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${primary} px-4! disabled:cursor-wait disabled:opacity-70`}>
          {busy && <Busy />}
          {save}
        </button>
        <button type="button" onClick={onClose} className={`${secondary} px-4!`}>Cancel</button>
      </div>
    </form>
  );
}

function Done({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-1.5 leading-5 text-foreground empty:sr-only">
      {children && (
        <>
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-(--ok)" />
          <span className="min-w-0">{children}</span>
        </>
      )}
    </p>
  );
}

export function NameRow({ name, open, onOpen, onClose }: Opens & { name: string }) {
  const router = useRouter();
  const { busy, problem, submit } = useSaving(async (form) => {
    const next = String(form.get("name")).trim();
    if (!next) return "Type a name first.";
    const wrong = await wrongIn(authClient.updateUser({ name: next }));
    if (wrong) return wrong;
    router.refresh();
    onClose();
    return null;
  });
  return (
    <Row
      icon={<UserRound />}
      title="Name"
      value={open ? "Only you see it." : name}
      action={!open && <Change label="Change your name" onOpen={onOpen} />}>
      {open && (
        <RowForm label="Change name" save="Save name" busy={busy} problem={problem} onSubmit={submit} onClose={onClose}>
          <AuthField id="name" label="Name" autoComplete="name" maxLength={MAX_USER_NAME_LENGTH} defaultValue={name} autoFocus required />
        </RowForm>
      )}
    </Row>
  );
}

export function EmailRow({
  email,
  confirmed,
  canEmail,
  hasPassword,
  back,
  open,
  onOpen,
  onClose,
}: Opens & {
  email: string;
  confirmed: boolean;
  canEmail: boolean;
  hasPassword: boolean;
  back: string | null;
}) {
  const router = useRouter();
  const [done, setDone] = useState<string | null>(null);
  const change = useSaving(async (form) => {
    const next = String(form.get("email")).trim().toLowerCase();
    if (next === email) return "That is the address you have now.";
    const wrong = await wrongIn(
      authClient.$fetch("/change-email", {
        method: "POST",
        body: { newEmail: next, password: form.get("email-password"), callbackURL: "/settings" },
      }),
    );
    if (wrong) return wrong;
    if (confirmed) {
      setDone(`Open the link we sent to ${next}. Until then you sign in with the old address.`);
    } else {
      // An address that is taken is answered as if all went well.
      const now = await authClient.getSession().catch(() => null);
      if (now?.data?.user.email !== next) return "This email already has another account. Use a different one.";
      setDone(canEmail ? `Changed. We sent a link to ${next} to confirm it.` : "Your email is changed.");
      router.refresh();
    }
    onClose();
    return null;
  });
  const again = useSaving(async () => {
    const wrong = await wrongIn(authClient.sendVerificationEmail({ email, callbackURL: "/settings" }));
    if (!wrong) setDone(`We sent a link to ${email}. It works for one day.`);
    return wrong;
  });
  const waits = !confirmed && canEmail && !open;
  const problem = again.problem ?? (done ? null : back);

  return (
    <Row
      icon={<Mail />}
      title="Email"
      value={
        open ? (
          "You sign in with it."
        ) : (
          <span className="flex flex-wrap items-center gap-x-2.5">
            {email}
            {confirmed && (
              <span className="inline-flex items-center gap-1 text-xs text-foreground">
                <CircleCheck aria-hidden className="size-3.5 text-(--ok)" />
                Confirmed
              </span>
            )}
          </span>
        )
      }
      action={
        !open &&
        hasPassword && (
          <Change
            label="Change your email"
            onOpen={() => {
              setDone(null);
              onOpen();
            }}
          />
        )
      }>
      {open ? (
        <RowForm label="Change email" save="Save email" busy={change.busy} problem={change.problem} onSubmit={change.submit} onClose={onClose}>
          <AuthFields>
            <AuthField id="email" label="New email" type="email" autoComplete="email" autoFocus required />
            <AuthField id="email-password" label="Your password" type="password" autoComplete="current-password" required />
          </AuthFields>
        </RowForm>
      ) : waits || problem || done ? (
        <>
          {problem && <Problem>{problem}</Problem>}
          {waits && !done && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-(--well) py-2 pr-2 pl-3.5">
              <p className="min-w-0 flex-1 basis-52 leading-5 text-pretty">Not confirmed yet. Open the link in the email we sent you.</p>
              <button type="button" onClick={again.run} disabled={again.busy} className={small}>
                {again.busy && <Busy />}
                Send it again
              </button>
            </div>
          )}
          <Done>{done}</Done>
        </>
      ) : null}
    </Row>
  );
}

export function PasswordRow({
  email,
  set,
  canEmail,
  open,
  onOpen,
  onClose,
}: Opens & { email: string; set: boolean; canEmail: boolean }) {
  const [done, setDone] = useState<string | null>(null);
  const change = useSaving(async (form) => {
    const wrong = await wrongIn(
      authClient.changePassword({
        currentPassword: String(form.get("current-password")),
        newPassword: String(form.get("new-password")),
        revokeOtherSessions: true,
      }),
    );
    if (wrong) return wrong;
    setDone("Password changed. You are signed out everywhere else.");
    onClose();
    return null;
  });
  // Someone who came with Google proves that the address is theirs instead.
  const first = useSaving(async () => {
    const wrong = await wrongIn(authClient.requestPasswordReset({ email, redirectTo: "/reset-password" }));
    if (!wrong) setDone(`We sent a link to ${email}. It works for one hour.`);
    return wrong;
  });

  return (
    <Row
      icon={<KeyRound />}
      title="Password"
      value={open ? "Changing it signs you out everywhere but here." : set ? "••••••••••" : "You have none, because you use Google."}
      action={
        set
          ? !open && (
              <Change
                label="Change your password"
                onOpen={() => {
                  setDone(null);
                  onOpen();
                }}
              />
            )
          : canEmail && !done && (
              <button type="button" onClick={first.run} disabled={first.busy} className={small}>
                {first.busy && <Busy />}
                Choose one
              </button>
            )
      }>
      {open ? (
        <RowForm label="Change password" save="Change password" busy={change.busy} problem={change.problem} onSubmit={change.submit} onClose={onClose}>
          <AuthFields>
            <AuthField id="current-password" label="Current password" type="password" autoComplete="current-password" autoFocus required />
            <NewPassword id="new-password" label="New password" />
          </AuthFields>
        </RowForm>
      ) : first.problem || done ? (
        <>
          {first.problem && <Problem>{first.problem}</Problem>}
          <Done>{done}</Done>
        </>
      ) : null}
    </Row>
  );
}

export function GoogleRow({
  state,
  connection,
  only,
  back,
}: {
  state: GoogleState;
  connection: string | null;
  // Without a password, Google is the only way in and has to stay.
  only: boolean;
  back: string | null;
}) {
  const router = useRouter();
  const connected = connection !== null;
  const { busy, problem, run } = useSaving(async () => {
    if (connected) {
      const wrong = await wrongIn(authClient.unlinkAccount({ accountId: connection }));
      if (!wrong) router.refresh();
      return wrong;
    }
    if (state !== "ready") return NO_GOOGLE;
    return wrongIn(authClient.linkSocial({ provider: "google", callbackURL: "/settings", errorCallbackURL: "/settings" }));
  });
  const shown = problem ?? back;
  return (
    <Row
      icon={<GoogleLogo />}
      title="Google"
      value={
        !connected
          ? "Sign in with one press, without a password."
          : only
            ? "Connected. It is your only way in, so choose a password before you disconnect it."
            : "Connected. You can sign in with one press."
      }
      action={
        !(connected && only) && (
          <button type="button" aria-label={connected ? "Disconnect Google" : "Connect Google"} onClick={run} disabled={busy} className={small}>
            {busy && <Busy />}
            {connected ? "Disconnect" : "Connect"}
          </button>
        )
      }>
      {shown && <Problem>{shown}</Problem>}
    </Row>
  );
}

function DeleteWindow({ email, kept, hasPassword, onClose }: { email: string; kept: Kept; hasPassword: boolean; onClose: () => void }) {
  const router = useRouter();
  const keep = useRef<HTMLButtonElement>(null);
  const { busy, problem, submit } = useSaving(async (form) => {
    const password = form.get("delete-password");
    const wrong = await wrongIn(authClient.deleteUser(hasPassword ? { password: String(password) } : {}));
    if (!wrong) {
      router.push("/");
      router.refresh();
    }
    return wrong;
  });
  return (
    <Window title="Delete your account?" first={keep} onClose={onClose}>
      <form method="post" onSubmit={submit} className="p-5">
        <p className="leading-5 text-pretty">
          Your account <span className="font-medium wrap-anywhere">{email}</span>
          {kept.projects + kept.templates > 0 ? ` and its ${listOf(kept)} are erased, with every earlier version. ` : " is erased. "}
          {kept.projects > 0 && "Links you shared stop working. "}
          This can’t be undone.
        </p>
        {hasPassword && (
          <div className="mt-4">
            <AuthField id="delete-password" label="Your password" type="password" autoComplete="current-password" required />
          </div>
        )}
        {problem && <div className="mt-3"><Problem>{problem}</Problem></div>}
        <div className="mt-5 flex gap-2">
          <button ref={keep} type="button" onClick={onClose} className={`${primary} flex-1`}>Keep it</button>
          <button type="submit" disabled={busy} className={`${secondary} flex-1 text-(--hot) disabled:opacity-60`}>
            {busy ? "Deleting…" : "Delete it"}
          </button>
        </div>
      </form>
    </Window>
  );
}

export function DeleteRow({ email, kept, hasPassword }: { email: string; kept: Kept; hasPassword: boolean }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Row
        icon={<Trash2 />}
        title="Delete account"
        value={kept.projects > 0 ? "Every design goes with it. To keep one, export it as a file first." : "Everything in it goes too."}
        action={
          <button type="button" aria-label="Delete my account" onClick={() => setAsking(true)} className={`${small} text-(--hot)`}>Delete</button>
        }
      />
      {asking && <DeleteWindow email={email} kept={kept} hasPassword={hasPassword} onClose={() => setAsking(false)} />}
    </>
  );
}
