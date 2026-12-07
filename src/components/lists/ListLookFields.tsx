/* =====================================================================
   THE NAME AND LOOK OF A LIST
   The boxes shared by the New list and List properties windows: the name,
   where it is written, the cover symbol and the cover color. They are the
   binder windows' own pieces, so lists and binders are edited alike.
   ===================================================================== */

import { NameField, NameLayoutChoice, SymbolChoices, CoverChoices } from '@/components/binders/BinderChoices';
import { nameLimitFor, type NameLayout } from '@/lib/binderStorage';

// What is being typed and picked (the window keeps it)
export type ListForm = { name: string; symbol: string; cover: string; layout: NameLayout };

export default function ListLookFields({ form, onChange, onSubmit }: {
  form: ListForm;
  onChange: (form: ListForm) => void;
  onSubmit: () => void;     // Return in the name box
}) {
  return (
    <>
      <NameField value={form.name} onChange={(name) => onChange({ ...form, name })} onSubmit={onSubmit} layout={form.layout} />
      {/* Moving the name to the front shortens it to what fits there */}
      <NameLayoutChoice value={form.layout} sideLabel="Up the left side"
                        onChange={(layout) => onChange({ ...form, layout, name: form.name.slice(0, nameLimitFor(layout)) })} />
      <SymbolChoices legend="Cover symbol (or none)" value={form.symbol} onChange={(symbol) => onChange({ ...form, symbol })} />
      <CoverChoices value={form.cover} onChange={(cover) => onChange({ ...form, cover })} />
    </>
  );
}
