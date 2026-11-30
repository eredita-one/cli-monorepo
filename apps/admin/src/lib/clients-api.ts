import "server-only";
import { callApiAsUser } from "@repo/auth/server";
import type {
  AddressType,
  ClientLocale,
  MaritalStatus,
  NationalityAcquisition,
  PropertyRegime,
  Sex,
} from "@repo/validation/clients";
import type { AttachmentContentType, AttachmentKind } from "@repo/validation/attachments";
import type { DocumentType, PersonType } from "@repo/validation/documents";
import { AUTH } from "@/auth-config";
import type { AuditCategory } from "./audit-categories";

// Cadastro de clientes da api-backend (`/admin/clients`), chamado em nome de quem está
// logado. Toda regra (validação, máscara de dados sensíveis, vínculo pelo documento) é da
// API; aqui só há o transporte. Toda gravação devolve a ficha atualizada.

export type StaffRef = { id: string; name: string | null };

export type PrimaryDocument = { type: DocumentType; number: string; masked: boolean };

export type ClientDocument = PrimaryDocument & {
  id: string;
  issuingCountry: string;
  issuingAuthority: string | null;
  issuingRegion: string | null;
  issueDate: string | null;
  expiryDate: string | null;
  isPrimary: boolean;
};

export type ClientAddress = {
  id: string;
  type: AddressType;
  isPrimary: boolean;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  postalCode: string | null;
  city: string | null;
  state: string | null;
  country: string;
};

export type ClientNationality = { country: string; acquisition: NationalityAcquisition };

/** Campos da ficha (os mesmos para ler e gravar). */
export type ClientProfile = {
  legalName: string | null;
  tradeName: string | null;
  incorporationDate: string | null;
  givenNames: string | null;
  familyNames: string | null;
  socialName: string | null;
  useSocialName: boolean;
  sex: Sex | null;
  birthDate: string | null;
  birthCountry: string | null;
  birthCity: string | null;
  fatherName: string | null;
  motherName: string | null;
  occupation: string | null;
  /** Nulos sem a permissão de dados sensíveis (veja `sensitiveDataVisible`). */
  maritalStatus: MaritalStatus | null;
  propertyRegime: PropertyRegime | null;
  marriageCountry: string | null;
  email: string | null;
  mobilePhone: string | null;
  phone: string | null;
  preferredLanguage: ClientLocale | null;
  notes: string | null;
};

export type Client = ClientProfile & {
  id: string;
  personId: string;
  type: PersonType;
  /** Nome de exibição: nome social (se marcado), nome civil ou razão social. */
  name: string;
  nationalities: ClientNationality[];
  documents: ClientDocument[];
  addresses: ClientAddress[];
  primaryDocument: PrimaryDocument | null;
  sensitiveDataVisible: boolean;
  createdAt: string;
  createdBy: StaffRef | null;
  updatedAt: string;
  updatedBy: StaffRef | null;
};

export type ClientListItem = {
  id: string;
  personId: string;
  type: PersonType;
  name: string;
  tradeName: string | null;
  email: string | null;
  mobilePhone: string | null;
  primaryDocument: PrimaryDocument | null;
  city: string | null;
  country: string | null;
  createdAt: string;
};

export type ClientPage = { items: ClientListItem[]; total: number; page: number; pageSize: number };

export type ClientListQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  type?: PersonType;
  country?: string;
  sort?: "name" | "recent";
};

export type NewDocument = {
  type: DocumentType;
  number: string;
  issuingCountry?: string;
  issuingAuthority?: string;
  issuingRegion?: string;
  issueDate?: string;
  expiryDate?: string;
};

export type DocumentChanges = Partial<Record<Exclude<keyof NewDocument, "type">, string | null>>;

export type NewAddress = {
  type: AddressType;
  country: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  postalCode?: string;
  city?: string;
  state?: string;
};

export type AddressChanges = Partial<Record<keyof NewAddress, string | null>>;

export type CreateClientBody = Partial<ClientProfile> & {
  type: PersonType;
  nationalities?: ClientNationality[];
  documents?: NewDocument[];
  addresses?: NewAddress[];
  confirmPossibleDuplicate?: boolean;
};

/** Ausente = não muda; `null` = limpa. */
export type UpdateClientBody = Partial<ClientProfile> & { nationalities?: ClientNationality[] };

/** `details` do 409 PERSON_DOCUMENT_MATCH. */
export type DocumentMatch = {
  personId: string;
  name: string;
  documentType: DocumentType;
  clientId: string | null;
};

/** Item de `details.matches` do 409 CLIENT_POSSIBLE_DUPLICATE. */
export type PossibleDuplicate = {
  personId: string;
  name: string;
  birthDate: string | null;
  clientId: string | null;
};

/**
 * Um evento do histórico do cliente. `data` depende do `type` (veja o Swagger); os dados
 * sensíveis já vêm mascarados pela API ("•••", números de CPF/passaporte mascarados).
 */
export type AuditLogEntry = {
  id: string;
  type: string;
  occurredAt: string;
  /** Nulo quando foi o sistema (seed). */
  actor: StaffRef | null;
  data: Record<string, unknown>;
};

export type AuditLogPage = { items: AuditLogEntry[]; total: number; page: number; pageSize: number };

export type AuditLogQuery = { page?: number; pageSize?: number; category?: AuditCategory; search?: string };

/** Um arquivo de um documento do repositório (aba Documentos). */
export type AttachmentFile = {
  id: string;
  fileName: string;
  /** O tipo verdadeiro, conferido pela API nos primeiros bytes. */
  contentType: AttachmentContentType;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: StaffRef | null;
};

/** Documento do repositório: tipo, nome (detalhe) e os arquivos, na ordem de envio. */
export type Attachment = {
  id: string;
  kind: AttachmentKind;
  name: string | null;
  createdAt: string;
  createdBy: StaffRef | null;
  updatedAt: string;
  updatedBy: StaffRef | null;
  files: AttachmentFile[];
};

/** Arquivo a enviar (o tipo informado pelo navegador; a API confere depois). */
export type UploadRequest = { fileName: string; contentType: string; sizeBytes: number };

/** URL assinada de envio de um arquivo: PUT só com o corpo, até `expiresAt`. */
export type UploadTicket = { uploadKey: string; uploadUrl: string; expiresAt: string };

/** Arquivo já enviado ao armazenamento, para registrar no documento. */
export type UploadedFile = { uploadKey: string; fileName: string };

export type FileDisposition = "inline" | "attachment";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

function queryString(query: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
const api = <T>(path: string, method: Method = "GET", body?: unknown) =>
  callApiAsUser<T>(AUTH, path, { method, body });

/** Ids vêm da URL: codificados para não virarem outro caminho da API. */
const id = encodeURIComponent;

export const clientsApi = {
  list: (query: ClientListQuery) => api<ClientPage>(`/admin/clients${queryString(query)}`),
  get: (clientId: string) => api<Client>(`/admin/clients/${id(clientId)}`),
  /** Exige `admin.clients.audit.view` além de ver o cliente. */
  auditLog: (clientId: string, query: AuditLogQuery) =>
    api<AuditLogPage>(`/admin/clients/${id(clientId)}/audit${queryString(query)}`),
  create: (body: CreateClientBody) => api<Client>("/admin/clients", "POST", body),
  link: (personId: string) => api<Client>("/admin/clients/link", "POST", { personId }),
  update: (clientId: string, body: UpdateClientBody) =>
    api<Client>(`/admin/clients/${id(clientId)}`, "PATCH", body),

  addDocument: (clientId: string, body: NewDocument) =>
    api<Client>(`/admin/clients/${id(clientId)}/documents`, "POST", body),
  updateDocument: (clientId: string, documentId: string, body: DocumentChanges) =>
    api<Client>(`/admin/clients/${id(clientId)}/documents/${id(documentId)}`, "PATCH", body),
  removeDocument: (clientId: string, documentId: string) =>
    api<Client>(`/admin/clients/${id(clientId)}/documents/${id(documentId)}`, "DELETE"),
  setPrimaryDocument: (clientId: string, documentId: string) =>
    api<Client>(`/admin/clients/${id(clientId)}/documents/${id(documentId)}/primary`, "PUT"),

  addAddress: (clientId: string, body: NewAddress) =>
    api<Client>(`/admin/clients/${id(clientId)}/addresses`, "POST", body),
  updateAddress: (clientId: string, addressId: string, body: AddressChanges) =>
    api<Client>(`/admin/clients/${id(clientId)}/addresses/${id(addressId)}`, "PATCH", body),
  removeAddress: (clientId: string, addressId: string) =>
    api<Client>(`/admin/clients/${id(clientId)}/addresses/${id(addressId)}`, "DELETE"),
  setPrimaryAddress: (clientId: string, addressId: string) =>
    api<Client>(`/admin/clients/${id(clientId)}/addresses/${id(addressId)}/primary`, "PUT"),

  // Repositório de arquivos (aba Documentos): ver = `admin.documents.view`; enviar e editar
  // = `admin.documents.attach`; remover = `admin.documents.remove`. Sem o armazenamento
  // configurado, envio e leitura respondem 503 STORAGE_UNAVAILABLE (a lista funciona).
  attachments: (clientId: string) => api<Attachment[]>(`/admin/clients/${id(clientId)}/attachments`),
  /** URLs assinadas de envio (10 min), na ordem dos arquivos. */
  requestUploads: (clientId: string, files: UploadRequest[]) =>
    api<{ uploads: UploadTicket[] }>(`/admin/clients/${id(clientId)}/attachments/uploads`, "POST", { files }),
  createAttachment: (clientId: string, body: { kind: AttachmentKind; name?: string; files: UploadedFile[] }) =>
    api<Attachment>(`/admin/clients/${id(clientId)}/attachments`, "POST", body),
  addAttachmentFiles: (clientId: string, attachmentId: string, files: UploadedFile[]) =>
    api<Attachment>(`/admin/clients/${id(clientId)}/attachments/${id(attachmentId)}/files`, "POST", { files }),
  /** `name: null` limpa o nome (menos em OTHER, que exige). */
  updateAttachment: (clientId: string, attachmentId: string, body: { kind?: AttachmentKind; name?: string | null }) =>
    api<Attachment>(`/admin/clients/${id(clientId)}/attachments/${id(attachmentId)}`, "PATCH", body),
  /** 409 ATTACHMENT_LAST_FILE: o último arquivo só sai removendo o documento. */
  removeAttachmentFile: (clientId: string, attachmentId: string, fileId: string) =>
    api<Attachment>(
      `/admin/clients/${id(clientId)}/attachments/${id(attachmentId)}/files/${id(fileId)}`,
      "DELETE",
    ),
  removeAttachment: (clientId: string, attachmentId: string) =>
    api<void>(`/admin/clients/${id(clientId)}/attachments/${id(attachmentId)}`, "DELETE"),
  /** Link de leitura de ~1 min: `inline` abre no navegador, `attachment` baixa. */
  attachmentFileUrl: (clientId: string, attachmentId: string, fileId: string, disposition: FileDisposition) =>
    api<{ url: string; expiresAt: string }>(
      `/admin/clients/${id(clientId)}/attachments/${id(attachmentId)}/files/${id(fileId)}/url${queryString({ disposition })}`,
    ),
};
