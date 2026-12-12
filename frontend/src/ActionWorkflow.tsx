import { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ApiOperationEntry, OpenApiDocument, OpenApiSchema } from './types';
import { ACCESS_TOKEN_KEY, API_BASE_URL, buildRequestUrl, isProposedOperation, makeExample } from './api';
import type { PortalAction } from './portals';

type Language = 'en' | 'fr';

const copy = {
  en: {
    back: 'Back to work area',
    eyebrow: 'Staff workflow',
    parameters: 'Request parameters',
    requestBody: 'Details to record',
    submit: 'Submit',
    submitting: 'Submitting…',
    confirmTitle: 'Confirm this action',
    confirmHint: 'This action changes clinic data. Review the values above, then confirm to submit.',
    confirm: 'Confirm and submit',
    cancel: 'Go back and edit',
    response: 'Server response',
    responseEmpty: '(empty response body)',
    error: 'The request could not be completed.',
    networkError: 'The request could not reach the server. Check your connection and try again.',
    required: 'This field is required.',
    invalidJson: 'Enter valid JSON for this field.',
    invalidNumber: 'Enter a valid number.',
    proposed: 'This workflow runs for system testing while its final approval is confirmed.',
    missingToken: 'Sign in again: this workflow needs an access token.',
    success: 'Request completed',
  },
  fr: {
    back: "Retour à l'espace de travail",
    eyebrow: 'Flux de travail',
    parameters: 'Paramètres de la requête',
    requestBody: 'Informations à enregistrer',
    submit: 'Envoyer',
    submitting: 'Envoi en cours…',
    confirmTitle: 'Confirmer cette action',
    confirmHint: 'Cette action modifie les données de la clinique. Vérifiez les valeurs ci-dessus puis confirmez.',
    confirm: 'Confirmer et envoyer',
    cancel: 'Revenir à la saisie',
    response: 'Réponse du serveur',
    responseEmpty: '(réponse vide)',
    error: "La requête n'a pas pu être traitée.",
    networkError: 'Le serveur est injoignable. Vérifiez votre connexion puis réessayez.',
    required: 'Ce champ est obligatoire.',
    invalidJson: 'Saisissez du JSON valide pour ce champ.',
    invalidNumber: 'Saisissez un nombre valide.',
    proposed: 'Ce flux fonctionne pour les tests système pendant la confirmation de son approbation finale.',
    missingToken: 'Reconnectez-vous : ce flux de travail nécessite un jeton d’accès.',
    success: 'Requête terminée',
  },
} as const;

function resolveSchema(schema: OpenApiSchema | undefined, document: OpenApiDocument | null): OpenApiSchema | undefined {
  if (!schema) return undefined;
  if (schema.$ref && document?.components?.schemas) {
    const name = schema.$ref.split('/').pop() ?? '';
    return document.components.schemas[name] ?? schema;
  }
  return schema;
}

type FieldKind = 'string' | 'number' | 'boolean' | 'json';

interface FieldSpec {
  name: string;
  kind: FieldKind;
  required: boolean;
  enumValues?: string[];
  initial: string;
}

function fieldKindFor(schema: OpenApiSchema): FieldKind {
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return 'string';
  if (schema.type === 'object' || schema.type === 'array') return 'json';
  if (schema.type === 'number' || schema.type === 'integer') return 'number';
  if (schema.type === 'boolean') return 'boolean';
  return 'string';
}

function stringifyInitial(value: unknown, kind: FieldKind): string {
  if (value === undefined || value === null) return kind === 'json' ? '' : '';
  if (kind === 'json') return JSON.stringify(value, null, 2);
  return String(value);
}

function buildFields(operation: ApiOperationEntry, document: OpenApiDocument | null): FieldSpec[] {
  const mediaType = operation.operation.requestBody?.content ? Object.keys(operation.operation.requestBody.content)[0] : undefined;
  const rawSchema = mediaType ? operation.operation.requestBody?.content?.[mediaType]?.schema : undefined;
  const schema = resolveSchema(rawSchema, document);
  const properties = schema?.type === 'object' ? schema.properties : undefined;
  if (!properties) return [];
  const required = new Set(schema?.required ?? []);
  let example: Record<string, unknown> = {};
  try {
    example = (schema ? makeExample(schema, document ?? ({ openapi: '3.0.3', info: { title: '', version: '' }, paths: {} } as OpenApiDocument)) : {}) as Record<string, unknown>;
  } catch {
    example = {};
  }
  return Object.entries(properties).map(([name, propertySchema]) => {
    const resolved = resolveSchema(propertySchema, document) ?? propertySchema;
    const kind = fieldKindFor(resolved);
    return {
      name,
      kind,
      required: required.has(name),
      enumValues: Array.isArray(resolved.enum) ? resolved.enum.map(String) : undefined,
      initial: stringifyInitial(example[name], kind),
    };
  });
}

interface WorkflowResponse {
  status: number;
  body: string;
  correlationId?: string;
  isError: boolean;
  downloadName?: string;
}

function responseFileName(disposition: string | null, actionId: string, contentType: string): string {
  const declared = disposition?.match(/filename="?([^";]+)"?/i)?.[1];
  const extension = contentType.includes('pdf')
    ? 'pdf'
    : contentType.includes('csv')
      ? 'csv'
      : contentType.includes('spreadsheet')
        ? 'xlsx'
        : 'bin';
  return (declared ?? `${actionId}.${extension}`).replace(/[\\/:*?"<>|]/g, '_');
}

function isDownloadResponse(contentType: string): boolean {
  return contentType.includes('application/pdf')
    || contentType.includes('text/csv')
    || contentType.includes('spreadsheet')
    || contentType.includes('application/octet-stream');
}

export function ActionWorkflowPage({
  language,
  action,
  operation,
  document,
  backTo,
}: {
  language: Language;
  action: PortalAction;
  operation: ApiOperationEntry;
  document: OpenApiDocument | null;
  backTo: string;
}) {
  const text = copy[language];
  const parameters = operation.operation.parameters ?? [];
  const fields = useMemo(() => buildFields(operation, document), [operation, document]);
  const [parameterValues, setParameterValues] = useState<Record<string, string>>({});
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.name, field.initial])),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [requestState, setRequestState] = useState<'idle' | 'sending'>('idle');
  const [requestError, setRequestError] = useState('');
  const [response, setResponse] = useState<WorkflowResponse | null>(null);
  const isWrite = operation.method !== 'get';
  const proposed = isProposedOperation(operation.operation);

  function setField(name: string, value: string) {
    setFieldValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function buildBody(): { body?: BodyInit; contentHeader?: string } | null {
    if (fields.length === 0) return {};
    const nextErrors: Record<string, string> = {};
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = (fieldValues[field.name] ?? '').trim();
      if (!raw) {
        if (field.required) nextErrors[field.name] = text.required;
        continue;
      }
      if (field.kind === 'json') {
        try {
          payload[field.name] = JSON.parse(raw);
        } catch {
          nextErrors[field.name] = text.invalidJson;
        }
      } else if (field.kind === 'number') {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) nextErrors[field.name] = text.invalidNumber;
        else payload[field.name] = parsed;
      } else if (field.kind === 'boolean') {
        payload[field.name] = raw === 'true';
      } else {
        payload[field.name] = raw;
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return null;
    }
    setFieldErrors({});
    return { body: JSON.stringify(payload), contentHeader: 'application/json' };
  }

  async function send() {
    setRequestError('');
    setResponse(null);
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    if (!token) {
      setRequestError(text.missingToken);
      return;
    }

    const built = buildRequestUrl(
      operation.path,
      parameters.map((parameter) => ({ parameter, value: parameterValues[parameter.name ?? ''] ?? '' })),
    );
    if (built.missingPathParameter) {
      setRequestError(`${text.required} (${built.missingPathParameter})`);
      return;
    }

    const bodyResult = buildBody();
    if (bodyResult === null) return;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...built.headers,
    };
    if (bodyResult.contentHeader && bodyResult.body) headers['Content-Type'] = bodyResult.contentHeader;

    setRequestState('sending');
    try {
      const result = await fetch(built.url.toString(), {
        method: operation.method.toUpperCase(),
        headers,
        body: bodyResult.body,
      });
      const contentType = result.headers.get('content-type')?.toLowerCase() ?? '';
      if (result.ok && isDownloadResponse(contentType)) {
        const downloadName = responseFileName(result.headers.get('content-disposition'), action.id, contentType);
        const objectUrl = URL.createObjectURL(await result.blob());
        const anchor = window.document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = downloadName;
        anchor.click();
        URL.revokeObjectURL(objectUrl);
        setResponse({
          status: result.status,
          body: downloadName,
          correlationId: result.headers.get('x-correlation-id') ?? undefined,
          isError: false,
          downloadName,
        });
        return;
      }

      const rawBody = await result.text();
      let formattedBody = rawBody || text.responseEmpty;
      if (rawBody) {
        try {
          formattedBody = JSON.stringify(JSON.parse(rawBody), null, 2);
        } catch {
          formattedBody = rawBody;
        }
      }
      setResponse({
        status: result.status,
        body: formattedBody,
        correlationId: result.headers.get('x-correlation-id') ?? undefined,
        isError: !result.ok,
      });
    } catch (requestError) {
      setRequestError(requestError instanceof Error && requestError.message
        ? requestError.message
        : text.networkError);
    } finally {
      setRequestState('idle');
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestState === 'sending') return;
    if (isWrite) {
      const bodyResult = buildBody();
      if (bodyResult === null) return;
      setConfirming(true);
      return;
    }
    void send();
  }

  return (
    <div className="portal-workspace page-enter">
      <Link to={backTo} className="portal-back-link">← {text.back}</Link>
      <header className="portal-section-heading workspace-heading">
        <div>
          <p className="eyebrow">{text.eyebrow}</p>
          <h1>{action.title[language]}</h1>
          <p>{action.description[language]}</p>
        </div>
      </header>

      {proposed && (
        <div className="attention-banner attention-banner-warning" role="status">
          <span className="attention-symbol" aria-hidden="true">!</span>
          <p>{text.proposed}</p>
        </div>
      )}

      <section className="admin-panel workflow-panel" aria-label={action.title[language]}>
        {requestError && <p className="identity-alert identity-alert-error" role="alert">{requestError}</p>}

        <form onSubmit={onSubmit} className="workflow-form">
          {parameters.length > 0 && (
            <fieldset className="workflow-fieldset">
              <legend>{text.parameters}</legend>
              {parameters.map((parameter) => (
                <label className="workflow-field" key={`${parameter.in}-${parameter.name}`}>
                  <span>{parameter.name}{parameter.in ? ` (${parameter.in})` : ''}</span>
                  <input
                    type="text"
                    value={parameterValues[parameter.name ?? ''] ?? ''}
                    onChange={(event) => setParameterValues((current) => ({ ...current, [parameter.name ?? '']: event.target.value }))}
                  />
                </label>
              ))}
            </fieldset>
          )}

          {fields.length > 0 && (
            <fieldset className="workflow-fieldset">
              <legend>{text.requestBody}</legend>
              {fields.map((field) => (
                <label className="workflow-field" key={field.name}>
                  <span>
                    {field.name}
                    {field.required && <em className="workflow-required" aria-hidden="true"> *</em>}
                  </span>
                  {field.enumValues ? (
                    <select
                      value={fieldValues[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                    >
                      <option value="">{''}</option>
                      {field.enumValues.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  ) : field.kind === 'boolean' ? (
                    <select
                      value={fieldValues[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                    >
                      <option value="">{''}</option>
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : field.kind === 'json' ? (
                    <textarea
                      rows={4}
                      value={fieldValues[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                    />
                  ) : (
                    <input
                      type={field.kind === 'number' ? 'number' : 'text'}
                      value={fieldValues[field.name] ?? ''}
                      onChange={(event) => setField(field.name, event.target.value)}
                    />
                  )}
                  {fieldErrors[field.name] && <small className="patient-field-error">{fieldErrors[field.name]}</small>}
                </label>
              ))}
            </fieldset>
          )}

          {!confirming && (
            <button type="submit" className="button button-primary" disabled={requestState === 'sending'}>
              {requestState === 'sending' ? text.submitting : text.submit}
            </button>
          )}
        </form>

        {confirming && (
          <div className="workflow-confirm" role="group" aria-label={text.confirmTitle}>
            <h2>{text.confirmTitle}</h2>
            <p>{text.confirmHint}</p>
            <div className="patient-registration-actions">
              <button type="button" className="button button-primary" onClick={() => { setConfirming(false); void send(); }}>
                {text.confirm}
              </button>
              <button type="button" className="button button-secondary" onClick={() => setConfirming(false)}>
                {text.cancel}
              </button>
            </div>
          </div>
        )}

        {response && (
          <section className="workflow-response" aria-label={text.response}>
            <h2>
              {text.response} · {response.status}
              {!response.isError ? ` · ${text.success}` : ''}
            </h2>
            {response.isError && <p className="identity-alert identity-alert-error" role="alert">{text.error} (HTTP {response.status})</p>}
            {response.correlationId && <p className="workflow-correlation">x-correlation-id: {response.correlationId}</p>}
            {response.downloadName
              ? <p role="status">{response.downloadName}</p>
              : <pre>{response.body}</pre>}
          </section>
        )}
      </section>
    </div>
  );
}
