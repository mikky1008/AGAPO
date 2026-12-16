import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EMPTY_SIGNATORY, type Signatory } from "@/lib/pdfReport";

const STORAGE_KEY = "agapo.report.signatory";

const load = (): Signatory => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...EMPTY_SIGNATORY, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return EMPTY_SIGNATORY;
};

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Runs the PDF download. The dialog stays open (button disabled) until it finishes. */
  onConfirm: (signatory: Signatory) => Promise<void> | void;
}

/** Asks who prepared / approved the report, then downloads it. Names are remembered on this device. */
const ReportSignatoryDialog = ({ open, onOpenChange, title, onConfirm }: Props) => {
  const [sig, setSig] = useState<Signatory>(EMPTY_SIGNATORY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSig(load());
  }, [open]);

  const set = (k: keyof Signatory) => (e: React.ChangeEvent<HTMLInputElement>) => setSig({ ...sig, [k]: e.target.value });

  const submit = async () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sig));
    } catch {
      /* ignore */
    }
    setBusy(true);
    try {
      await onConfirm(sig);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Names appear on the signature lines at the end of the PDF. Leave blank to print empty lines for hand-signing.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Prepared by</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Full name</Label>
                <Input value={sig.preparedBy} onChange={set("preparedBy")} placeholder="e.g. Juan Dela Cruz" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Position / designation</Label>
                <Input value={sig.preparedByPosition} onChange={set("preparedByPosition")} placeholder="e.g. OSCA Staff" />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Approved by</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Full name</Label>
                <Input value={sig.approvedBy} onChange={set("approvedBy")} placeholder="e.g. Maria Santos" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Position / designation</Label>
                <Input value={sig.approvedByPosition} onChange={set("approvedByPosition")} placeholder="e.g. OSCA Head" />
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button className="flex-1" disabled={busy} onClick={submit}>
              {busy ? "Generating…" : "Download PDF"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ReportSignatoryDialog;
