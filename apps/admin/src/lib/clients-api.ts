import "server-only";
import { callApiAsUser } from "@repo/auth/server";
import type {
  AddressType,
  CitizenshipAcquisition,
  ClientLocale,
  MaritalStatus,
  Sex,
} from "@repo/validation/clients";
import type { DocumentFileContentType, PartyDocumentType } from "@repo/validation/party-documents";
import type { PartyRelationshipType, PropertyRegime, Relation, UnionType } from "@repo/validation/relationships";
import type { PersonType, TaxIdentifierType } from "@repo/validation/tax-identifiers";
import { AUTH } from "@/auth-config";
import type { AuditCategory } from "./audit-categories";

// Cadastro de clientes da api-backend (`/admin/clients`), chamado em nome de quem está
// logado. Toda regra (validação, máscara de dados sensíveis, vínculo pelo número fiscal) é
// da API; aqui só há o transporte. Toda gravação devolve a ficha atualizada.

export type StaffRef = { id: string; name: string | null };

export type ClientStatus = "ACTIVE" | "INACTIVE";
export type ClientInterest = "ITALIAN_CITIZENSHIP" | "IMMIGRATION" | "REAL_ESTATE" | "WEALTH_ADVISORY";
export type ClientOrigin = "REFERRAL" | "WEBSITE" | "SOCIAL_MEDIA" | "EVENT" | "PARTNER" | "OTHER";

/** Número fiscal principal (o primeiro na ordem do catálogo); `value` pode vir mascarado. */
export type MainTaxIdentifier = { type: TaxIdentifierType; value: string; masked: boolean };

export type TaxIdentifier = MainTaxIdentifier & { id: string; country: string };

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

export type ClientCitizenship = { country: string; acquisition: CitizenshipAcquisition };

/** Dados comerciais do cliente (`PATCH /:id/commercial`). */
export type ClientCommercial = {
  startDate: string;
  interests: ClientInterest[];
  origin: ClientOrigin | null;
  originDetail: string | null;
  notes: string | null;
  updatedAt: string;
  updatedBy: StaffRef | null;
};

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
  deathDate: string | null;
  deathCountry: string | null;
  deathCity: string | null;
  occupation: string | null;
  /** Nulo sem a permissão de dados sensíveis (veja `sensitiveDataVisible`). */
  maritalStatus: MaritalStatus | null;
  email: string | null;
  phone: string | null;
  preferredLanguage: ClientLocale | null;
  notes: string | null;
};

export type Client = ClientProfile & {
  id: string;
  partyId: string;
  /** Número do cliente (`AAAA-NNNNN`), imutável. */
  number: string;
  status: ClientStatus;
  consultant: StaffRef | null;
  commercial: ClientCommercial;
  type: PersonType;
  /** Nome de exibição: nome social (se marcado), nome civil ou razão social. */
  name: string;
  citizenships: ClientCitizenship[];
  taxIdentifiers: TaxIdentifier[];
  addresses: ClientAddress[];
  mainTaxIdentifier: MainTaxIdentifier | null;
  sensitiveDataVisible: boolean;
  createdAt: string;
  createdBy: StaffRef | null;
  updatedAt: string;
  updatedBy: StaffRef | null;
};

export type ClientListItem = {
  id: string;
  partyId: string;
  number: string;
  status: ClientStatus;
  consultant: StaffRef | null;
  type: PersonType;
  name: string;
  tradeName: string | null;
  email: string | null;
  phone: string | null;
  mainTaxIdentifier: MainTaxIdentifier | null;
  city: string | null;
  country: string | null;
  createdAt: string;
};

export type ClientPage = { items: ClientListItem[]; total: number; page: number; pageSize: number };

/** Consultor elegível (`GET /consultants`). */
export type Consultant = { id: string; name: string };

/** Pessoa já cadastrada (`GET /candidates`): `client` preenchido = já é cliente. */
export type Candidate = {
  partyId: string;
  type: PersonType;
  name: string;
  tradeName: string | null;
  birthDate: string | null;
  email: string | null;
  client: { id: string; number: string; status: ClientStatus } | null;
};

export type CandidatePage = { items: Candidate[]; total: number; page: number; pageSize: number };

/** Dados comerciais enviados no cadastro e no vínculo (tudo opcional). */
export type CommercialInput = {
  consultantId?: string;
  startDate?: string;
  interests?: ClientInterest[];
  origin?: ClientOrigin;
  originDetail?: string;
  notes?: string;
};

/** Alteração dos dados comerciais: ausente = não muda; `null` limpa (menos o início). */
export type CommercialChanges = {
  startDate?: string;
  interests?: ClientInterest[];
  origin?: ClientOrigin | null;
  originDetail?: string | null;
  notes?: string | null;
};

export type ClientListQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  type?: PersonType;
  country?: string;
  sort?: "name" | "recent";
  status?: ClientStatus;
  consultantId?: string;
  interest?: ClientInterest;
};

export type NewTaxIdentifier = { type: TaxIdentifierType; value: string };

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
  citizenships?: ClientCitizenship[];
  taxIdentifiers?: NewTaxIdentifier[];
  addresses?: NewAddress[];
  confirmPossibleDuplicate?: boolean;
  commercial?: CommercialInput;
};

/** Ausente = não muda; `null` = limpa. */
export type UpdateClientBody = Partial<ClientProfile> & { citizenships?: ClientCitizenship[] };

/** `details` do 409 TAX_IDENTIFIER_MATCH (`clientId` nulo: a parte ainda não é cliente). */
export type TaxIdentifierMatch = {
  partyId: string;
  name: string;
  type: TaxIdentifierType;
  clientId: string | null;
};

/** `details` do 409 CLIENT_ALREADY_EXISTS (nulos no caso raro de não reler o cliente). */
export type ExistingClient = {
  clientId: string | null;
  number: string | null;
  status: ClientStatus | null;
};

/** Item de `details.matches` do 409 CLIENT_POSSIBLE_DUPLICATE. */
export type PossibleDuplicate = {
  partyId: string;
  name: string;
  birthDate: string | null;
  clientId: string | null;
};

/** Dados de uma relação (`null` = não informado; `endDate` nulo = vigente). */
export type RelationshipDetails = {
  startDate: string | null;
  endDate: string | null;
  unionType: UnionType | null;
  propertyRegime: PropertyRegime | null;
  /** País de registro da união (ISO-2). */
  country: string | null;
  /** Escopo da representação. */
  description: string | null;
};

/** A pessoa do outro lado da relação. */
export type RelationshipParty = { id: string; type: PersonType; name: string; birthDate: string | null };

/** Relação do cliente (`GET /:id/relationships`); `relation` é o que a outra parte é para o cliente. */
export type Relationship = {
  id: string;
  type: PartyRelationshipType;
  relation: Relation;
  details: RelationshipDetails;
  /** Sem data de fim (parentesco é sempre vigente). */
  current: boolean;
  party: RelationshipParty;
  /** A pessoa vinculada também é cliente (nunca vêm dados comerciais). */
  client: { id: string; number: string; status: ClientStatus } | null;
  createdAt: string;
  updatedAt: string;
};

/** Pessoa vinculada aberta pela relação (`GET …/:relationshipId/party`): a ficha sem os dados do cliente. */
export type RelatedParty = Omit<Client, "id" | "number" | "status" | "consultant" | "commercial"> & {
  relationship: Relationship;
};

/** Resposta das gravações do perfil: a ficha do cliente ou a da pessoa vinculada. */
export type PartyResponse = Client | RelatedParty;

/** Pessoa nova criada junto com a relação: ficha, cidadanias e números fiscais (sem endereços). */
export type NewRelatedPartyBody = Partial<ClientProfile> & {
  type: PersonType;
  citizenships?: ClientCitizenship[];
  taxIdentifiers?: NewTaxIdentifier[];
  confirmPossibleDuplicate?: boolean;
};

/** Dados da relação; no PATCH, ausente não muda e `null` limpa. */
export type RelationshipChanges = { [Field in keyof RelationshipDetails]?: RelationshipDetails[Field] | null };

export type AddRelationshipBody = { relation: Relation; details?: RelationshipChanges } & (
  | { partyId: string; newParty?: undefined }
  | { newParty: NewRelatedPartyBody; partyId?: undefined }
);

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

/** Um arquivo de um documento da parte (aba Documentos). */
export type PartyDocumentFile = {
  id: string;
  fileName: string;
  /** O tipo verdadeiro, conferido pela API nos primeiros bytes. */
  contentType: DocumentFileContentType;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: StaffRef | null;
};

/**
 * Documento da parte: tipo, dados de emissão (conforme o catálogo do tipo) e os arquivos,
 * na ordem de envio. `number` vem mascarado (`masked`) nos tipos sensíveis para quem não
 * tem `admin.clients.sensitive.view`.
 */
export type PartyDocument = {
  id: string;
  type: PartyDocumentType;
  /** Detalhe do documento; obrigatório no tipo OTHER. */
  name: string | null;
  number: string | null;
  masked: boolean;
  issuingCountry: string | null;
  issuingAuthority: string | null;
  issuingRegion: string | null;
  /** `AAAA-MM-DD`. */
  issueDate: string | null;
  expiryDate: string | null;
  createdAt: string;
  createdBy: StaffRef | null;
  updatedAt: string;
  updatedBy: StaffRef | null;
  files: PartyDocumentFile[];
};

/** Dados de emissão de um documento: na criação, ausente = não informado. */
export type PartyDocumentDetails = {
  name?: string;
  number?: string;
  issuingCountry?: string;
  issuingAuthority?: string;
  issuingRegion?: string;
  issueDate?: string;
  expiryDate?: string;
};

/** Alteração: campo ausente não muda; `null` limpa. */
export type PartyDocumentChanges = { type?: PartyDocumentType } & {
  [Field in keyof PartyDocumentDetails]?: string | null;
};

/** Arquivo a enviar (o tipo informado pelo navegador; a API confere depois). */
export type UploadRequest = { fileName: string; contentType: string; sizeBytes: number };

/** URL assinada de envio de um arquivo: PUT só com o corpo, até `expiresAt`. */
export type UploadTicket = { uploadKey: string; uploadUrl: string; expiresAt: string };

/** Arquivo já enviado ao armazenamento, para registrar no documento. */
export type UploadedFile = { uploadKey: string; fileName: string };

export type FileDisposition = "inline" | "attachment";

/**
 * De quem são os dados da ficha (perfil, números fiscais, endereços, documentos): do cliente
 * ou da pessoa vinculada a ele por uma relação. As rotas são as mesmas, sob prefixos diferentes.
 */
export type PartySubject = { clientId: string; relationshipId?: string };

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

/** Prefixo das rotas do sujeito: `/:id` (cliente) ou `/:id/relationships/:relationshipId/party` (pessoa vinculada). */
const subjectPath = ({ clientId, relationshipId }: PartySubject) =>
  relationshipId
    ? `/admin/clients/${id(clientId)}/relationships/${id(relationshipId)}/party`
    : `/admin/clients/${id(clientId)}`;

export const clientsApi = {
  list: (query: ClientListQuery) => api<ClientPage>(`/admin/clients${queryString(query)}`),
  get: (clientId: string) => api<Client>(`/admin/clients/${id(clientId)}`),
  /** Exige `admin.clients.audit.view` além de ver o cliente. */
  auditLog: (clientId: string, query: AuditLogQuery) =>
    api<AuditLogPage>(`/admin/clients/${id(clientId)}/audit${queryString(query)}`),
  create: (body: CreateClientBody) => api<Client>("/admin/clients", "POST", body),
  link: (partyId: string, commercial?: CommercialInput) =>
    api<Client>("/admin/clients/link", "POST", { partyId, ...(commercial ? { commercial } : {}) }),
  /** Exige `admin.clients.view` + `admin.clients.edit`; busca de 2 a 100 letras. */
  candidates: (query: { search: string; type?: PersonType; page?: number; pageSize?: number }) =>
    api<CandidatePage>(`/admin/clients/candidates${queryString(query)}`),
  /** Consultores elegíveis (equipe ativa com acesso ao app Consultor). */
  consultants: () => api<Consultant[]>("/admin/clients/consultants"),
  /** Carteira: exige `admin.clients.portfolio.manage`. Repetir a ação não muda nada. */
  deactivate: (clientId: string) => api<Client>(`/admin/clients/${id(clientId)}/deactivate`, "POST"),
  reactivate: (clientId: string) => api<Client>(`/admin/clients/${id(clientId)}/reactivate`, "POST"),
  /** `null` tira o consultor; 400 CLIENT_CONSULTANT_NOT_ELIGIBLE se não for elegível. */
  changeConsultant: (clientId: string, consultantId: string | null) =>
    api<Client>(`/admin/clients/${id(clientId)}/consultant`, "PUT", { consultantId }),
  updateCommercial: (clientId: string, body: CommercialChanges) =>
    api<Client>(`/admin/clients/${id(clientId)}/commercial`, "PATCH", body),
  update: (subject: PartySubject, body: UpdateClientBody) =>
    api<PartyResponse>(subjectPath(subject), "PATCH", body),

  addTaxIdentifier: (subject: PartySubject, body: NewTaxIdentifier) =>
    api<PartyResponse>(`${subjectPath(subject)}/tax-identifiers`, "POST", body),
  updateTaxIdentifier: (subject: PartySubject, taxIdentifierId: string, body: { value: string }) =>
    api<PartyResponse>(`${subjectPath(subject)}/tax-identifiers/${id(taxIdentifierId)}`, "PATCH", body),
  removeTaxIdentifier: (subject: PartySubject, taxIdentifierId: string) =>
    api<PartyResponse>(`${subjectPath(subject)}/tax-identifiers/${id(taxIdentifierId)}`, "DELETE"),

  addAddress: (subject: PartySubject, body: NewAddress) =>
    api<PartyResponse>(`${subjectPath(subject)}/addresses`, "POST", body),
  updateAddress: (subject: PartySubject, addressId: string, body: AddressChanges) =>
    api<PartyResponse>(`${subjectPath(subject)}/addresses/${id(addressId)}`, "PATCH", body),
  removeAddress: (subject: PartySubject, addressId: string) =>
    api<PartyResponse>(`${subjectPath(subject)}/addresses/${id(addressId)}`, "DELETE"),
  setPrimaryAddress: (subject: PartySubject, addressId: string) =>
    api<PartyResponse>(`${subjectPath(subject)}/addresses/${id(addressId)}/primary`, "PUT"),

  // Relações (aba Relações): ver e abrir a pessoa vinculada = `admin.clients.relationships.view`;
  // criar = `edit` + `relationships.manage`; alterar e remover = `relationships.manage`.
  relationships: (clientId: string) => api<Relationship[]>(`/admin/clients/${id(clientId)}/relationships`),
  /** 409 PARTY_RELATIONSHIP_DUPLICATE | _CYCLE | _LIMIT (`details.reason`: `parents` | `currentUnion`); com `newParty`, também TAX_IDENTIFIER_MATCH e CLIENT_POSSIBLE_DUPLICATE. */
  addRelationship: (clientId: string, body: AddRelationshipBody) =>
    api<Relationship>(`/admin/clients/${id(clientId)}/relationships`, "POST", body),
  updateRelationship: (clientId: string, relationshipId: string, body: RelationshipChanges) =>
    api<Relationship>(`/admin/clients/${id(clientId)}/relationships/${id(relationshipId)}`, "PATCH", body),
  /** Só para lançamento errado: fim de união ou de tutela é `endDate` (PATCH). */
  removeRelationship: (clientId: string, relationshipId: string) =>
    api<void>(`/admin/clients/${id(clientId)}/relationships/${id(relationshipId)}`, "DELETE"),
  relatedParty: (clientId: string, relationshipId: string) =>
    api<RelatedParty>(`/admin/clients/${id(clientId)}/relationships/${id(relationshipId)}/party`),

  // Documentos da parte (aba Documentos): ver = `admin.documents.view`; enviar e editar
  // = `admin.documents.attach`; remover = `admin.documents.remove`. Sem o armazenamento
  // configurado, envio e leitura respondem 503 STORAGE_UNAVAILABLE (a lista funciona).
  documents: (subject: PartySubject) => api<PartyDocument[]>(`${subjectPath(subject)}/documents`),
  /** URLs assinadas de envio (10 min), na ordem dos arquivos. */
  requestUploads: (subject: PartySubject, files: UploadRequest[]) =>
    api<{ uploads: UploadTicket[] }>(`${subjectPath(subject)}/documents/uploads`, "POST", { files }),
  createDocument: (subject: PartySubject, body: { type: PartyDocumentType; files: UploadedFile[] } & PartyDocumentDetails) =>
    api<PartyDocument>(`${subjectPath(subject)}/documents`, "POST", body),
  addDocumentFiles: (subject: PartySubject, documentId: string, files: UploadedFile[]) =>
    api<PartyDocument>(`${subjectPath(subject)}/documents/${id(documentId)}/files`, "POST", { files }),
  /** 403 AUTH_PERMISSION_DENIED: número sensível (ou tipo/número de um que já tem) sem a permissão. */
  updateDocument: (subject: PartySubject, documentId: string, body: PartyDocumentChanges) =>
    api<PartyDocument>(`${subjectPath(subject)}/documents/${id(documentId)}`, "PATCH", body),
  /** 409 PARTY_DOCUMENT_LAST_FILE: o último arquivo só sai removendo o documento. */
  removeDocumentFile: (subject: PartySubject, documentId: string, fileId: string) =>
    api<PartyDocument>(
      `${subjectPath(subject)}/documents/${id(documentId)}/files/${id(fileId)}`,
      "DELETE",
    ),
  removeDocument: (subject: PartySubject, documentId: string) =>
    api<void>(`${subjectPath(subject)}/documents/${id(documentId)}`, "DELETE"),
  /** Link de leitura de ~1 min: `inline` abre no navegador, `attachment` baixa. */
  documentFileUrl: (subject: PartySubject, documentId: string, fileId: string, disposition: FileDisposition) =>
    api<{ url: string; expiresAt: string }>(
      `${subjectPath(subject)}/documents/${id(documentId)}/files/${id(fileId)}/url${queryString({ disposition })}`,
    ),
};
