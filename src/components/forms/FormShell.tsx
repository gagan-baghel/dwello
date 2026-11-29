import { useState, type ReactNode } from "react";
import { Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../ui";
import { errorText } from "../../lib/utils";

export const text = (f: FormData, key: string) =>
  String(f.get(key) ?? "").trim();
export const number = (f: FormData, key: string) => Number(f.get(key));
export const cents = (f: FormData, key: string) =>
  Math.round(number(f, key) * 100);
export function FormShell({
  title,
  description,
  children,
  onClose,
  onSave,
  submit = "Save changes",
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  onSave: (f: FormData) => Promise<unknown>;
  submit?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      dismissible={!busy}
    >
      <form
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            await onSave(f);
            toast.success("Saved to your workspace");
            onClose();
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">{children}</div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <Check size={16} />
            )}
            {busy ? "Saving…" : submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function Confirm({
  title,
  description,
  action,
  onClose,
  label = "Confirm",
}: {
  title: string;
  description: string;
  action: () => Promise<unknown>;
  onClose: () => void;
  label?: string;
}) {
  return (
    <FormShell
      title={title}
      description={description}
      submit={label}
      onClose={onClose}
      onSave={action}
    >
      <p className="muted field-full">
        This change will be recorded in your workspace activity.
      </p>
    </FormShell>
  );
}
