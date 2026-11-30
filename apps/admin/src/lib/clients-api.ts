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
import type { DocumentType, PersonType } from "@repo/validation/documents";
import { AUTH } from "@/auth-config";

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

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const api = <T>(path: string, method: Method = "GET", body?: unknown) =>
  callApiAsUser<T>(AUTH, path, { method, body });

/** Ids vêm da URL: codificados para não virarem outro caminho da API. */
const id = encodeURIComponent;

export const clientsApi = {
  list: (query: ClientListQuery) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    const qs = params.toString();
    return api<ClientPage>(`/admin/clients${qs ? `?${qs}` : ""}`);
  },
  get: (clientId: string) => api<Client>(`/admin/clients/${id(clientId)}`),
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
};
