import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  setDoc,
  type Firestore,
} from "../firebase/firestore";
import {
  SITE_DESCRIPTION_MAX_LENGTH,
  SITE_TITLE_MAX_LENGTH,
  SITE_URL_MAX_LENGTH,
  type Site,
} from "../domain/site";
import { StoreError } from "./store-error";
import type { SiteRepository } from "./sites-repository";

export const SITES_COLLECTION = "sites";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function documentPath(id: string): string {
  return `${SITES_COLLECTION}/${id}`;
}

/** Converts a Firestore document into a Site. The document id is authoritative. */
export function parseSiteDocument(id: string, data: unknown): Site {
  if (typeof id !== "string" || id.trim().length === 0 || !isRecord(data)) {
    throw new StoreError("Unexpected site document: expected an object with an id.");
  }
  const { title, url, description, createdAt, updatedAt } = data;
  const visits = data.visits === undefined ? 0 : data.visits;
  const lastVisitedAt =
    data.lastVisitedAt === undefined ? null : data.lastVisitedAt;
  if (
    typeof title !== "string" ||
    title.trim().length === 0 ||
    title.length > SITE_TITLE_MAX_LENGTH ||
    typeof url !== "string" ||
    url.length === 0 ||
    url.length > SITE_URL_MAX_LENGTH ||
    typeof description !== "string" ||
    description.length > SITE_DESCRIPTION_MAX_LENGTH ||
    typeof visits !== "number" ||
    !Number.isSafeInteger(visits) ||
    visits < 0 ||
    (lastVisitedAt !== null && typeof lastVisitedAt !== "string") ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string"
  ) {
    throw new StoreError(
      `Unexpected document shape for ${SITES_COLLECTION}/${id}: title, url, description, visits, lastVisitedAt, createdAt, and updatedAt are invalid.`,
    );
  }

  return { id, title, url, description, visits, lastVisitedAt, createdAt, updatedAt };
}

function siteFields(site: Site) {
  return {
    title: site.title,
    url: site.url,
    description: site.description,
    visits: site.visits,
    lastVisitedAt: site.lastVisitedAt,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

export function createFirestoreSiteRepository(db: Firestore): SiteRepository {
  const sites = () => collection(db, SITES_COLLECTION);
  const siteRef = (id: string) => doc(db, SITES_COLLECTION, id);

  return {
    async list() {
      const snapshot = await getDocs(sites());
      return snapshot.docs.map((entry) => parseSiteDocument(entry.id, entry.data()));
    },

    async get(id) {
      const snapshot = await getDoc(siteRef(id));
      return snapshot.exists() ? parseSiteDocument(snapshot.id, snapshot.data()) : null;
    },

    async insert(site) {
      await setDoc(siteRef(site.id), siteFields(site));
      return { ...site };
    },

    async update(id, update) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = siteRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return null;
          }
          const current = parseSiteDocument(snapshot.id, snapshot.data());
          const next = update(current);
          transaction.set(reference, siteFields(next));
          return { ...next };
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not update ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },

    async remove(id) {
      try {
        return await runTransaction(db, async (transaction) => {
          const reference = siteRef(id);
          const snapshot = await transaction.get(reference);
          if (!snapshot.exists()) {
            return false;
          }
          transaction.delete(reference);
          return true;
        });
      } catch (error) {
        if (error instanceof StoreError) {
          throw error;
        }
        throw new StoreError(
          `Could not remove ${documentPath(id)}: ${(error as Error).message}`,
        );
      }
    },
  };
}
