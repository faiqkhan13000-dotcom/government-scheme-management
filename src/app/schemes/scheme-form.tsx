import { SchemeStatus, type Scheme } from "@prisma/client";
import { FormField, selectClassName } from "@/components/form-field";
import { ManagementForm } from "@/components/management-form";
import { displayLabel } from "@/components/portal";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveScheme } from "./actions";

export function SchemeForm({ scheme }: { scheme?: Scheme }) {
  return (
    <ManagementForm action={saveScheme.bind(null, scheme?.id ?? null)} submit={scheme ? "Save scheme" : "Create scheme"}>
      <fieldset className="form-group">
        <legend>Scheme information</legend>
        <FormField label="Scheme code"><Input name="code" defaultValue={scheme?.code} maxLength={50} required /></FormField>
        <FormField label="Category"><Input name="category" defaultValue={scheme?.category} maxLength={120} required /></FormField>
        <div className="sm:col-span-2"><FormField label="Scheme title"><Input name="title" defaultValue={scheme?.title} maxLength={255} required /></FormField></div>
        <div className="sm:col-span-2"><FormField label="Description"><Textarea name="description" defaultValue={scheme?.description ?? ""} maxLength={5000} /></FormField></div>
      </fieldset>
      <fieldset className="form-group">
        <legend>Cost and timeline</legend>
        <FormField label="Approved cost (PKR millions)"><Input name="approvedCost" inputMode="decimal" defaultValue={scheme?.approvedCost.toFixed(2)} required /></FormField>
        <FormField label="Status">
          <select name="status" className={selectClassName} defaultValue={scheme?.status ?? SchemeStatus.PLANNING}>
            {Object.values(SchemeStatus).map((status) => <option key={status} value={status}>{displayLabel(status)}</option>)}
          </select>
        </FormField>
        <FormField label="Start date"><Input name="startDate" type="date" defaultValue={scheme?.startDate?.toISOString().slice(0, 10)} /></FormField>
        <FormField label="Target end date"><Input name="targetEndDate" type="date" defaultValue={scheme?.targetEndDate?.toISOString().slice(0, 10)} /></FormField>
      </fieldset>
      <fieldset className="form-group">
        <legend>Department and contact</legend>
        <FormField label="Wing"><Input name="wing" defaultValue={scheme?.wing ?? ""} maxLength={120} /></FormField>
        <FormField label="District"><Input name="district" defaultValue={scheme?.district ?? ""} maxLength={120} /></FormField>
        <FormField label="Focal person"><Input name="focalPerson" defaultValue={scheme?.focalPerson ?? ""} maxLength={120} /></FormField>
        <FormField label="Contact"><Input name="focalContact" defaultValue={scheme?.focalContact ?? ""} maxLength={120} /></FormField>
      </fieldset>
    </ManagementForm>
  );
}
