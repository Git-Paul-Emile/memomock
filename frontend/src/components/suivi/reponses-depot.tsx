import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COMMENTAIRE_MAX } from "@/lib/commentaires";
import type { Commentaire } from "@/types";

/** Commentaires que l'étudiant déclare traités dans la version qu'il dépose (note par id). */
export function ReponsesDepot({
  commentaires,
  nom,
  notes,
  onChange,
}: {
  commentaires: Commentaire[];
  nom: (livrableId: string) => string;
  notes: Record<string, string>;
  onChange: (notes: Record<string, string>) => void;
}) {
  function cocher(id: string, coche: boolean) {
    const { [id]: _retiree, ...reste } = notes;
    onChange(coche ? { ...reste, [id]: "" } : reste);
  }
  return (
    <ul className="space-y-3">
      {commentaires.map((c) => (
        <li key={c.id} className="space-y-2 rounded-md border p-3">
          <div className="flex items-start gap-3">
            <Checkbox
              id={`traite-${c.id}`}
              checked={c.id in notes}
              onCheckedChange={(v) => cocher(c.id, v === true)}
              className="mt-0.5"
            />
            <Label
              htmlFor={`traite-${c.id}`}
              className="min-w-0 flex-1 flex-col items-start gap-1 leading-normal font-normal"
            >
              <span className="text-xs text-muted-foreground">{nom(c.livrableId)}</span>
              <span className="line-clamp-2 text-muted-foreground italic">
                « {(c.position ?? c).passage.replace(/^## /gm, "")} »
              </span>
              <span className="break-words whitespace-pre-line">
                {c.echanges.findLast((e) => e.type === "reouverture")?.texte ?? c.texte}
              </span>
            </Label>
          </div>
          {c.id in notes && (
            <div className="space-y-1 pl-7">
              <Label htmlFor={`note-${c.id}`} className="text-xs">
                Note pour l&apos;encadreur (facultative si vous avez modifié le passage)
              </Label>
              <Textarea
                id={`note-${c.id}`}
                rows={2}
                maxLength={COMMENTAIRE_MAX}
                value={notes[c.id]}
                onChange={(e) => onChange({ ...notes, [c.id]: e.target.value })}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
