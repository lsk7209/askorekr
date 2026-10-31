import { asc, count, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { plantImages, plantMetrics, plants, regions } from "@/db/schema";
import { getClimateGrade } from "@/features/diagnose/logic";
import { buildUniquePlantNameSlugMap, type PlantNameMap } from "./name-map";

const DEFAULT_REGION_CODE = "11680";

export type PlantDetail = {
  id: number;
  slug: string;
  koreanName: string;
  scientificName: string;
  family: string | null;
  genus: string | null;
  origin: string | null;
  climateScore: number;
  climateGrade: string;
  indoorOutdoorClass: string | null;
  difficultyScore: number | null;
  petSafetyScoreDog: number | null;
  petSafetyScoreCat: number | null;
  childSafetyScore: number | null;
  toxicityNotes: string | null;
  lightLuxMin: number | null;
  lightLuxMax: number | null;
  waterFreqDays: number | null;
  tempMinC: number | null;
  tempMaxC: number | null;
  humidityMinPct: number | null;
  humidityMaxPct: number | null;
  flowerMeaningPrimary: string | null;
  updatedAt: Date;
};

export type PlantSitemapItem = {
  slug: string;
  updatedAt: Date;
};

type FlowerMeaning = {
  primary?: string;
};

function getClimateScore(
  scores: Record<string, number> | null,
  regionCode = DEFAULT_REGION_CODE
) {
  return scores?.[regionCode] ?? 0;
}

function getPrimaryMeaning(flowerMeaning: FlowerMeaning | null) {
  return flowerMeaning?.primary ?? null;
}

export async function getPlantBySlug(slug: string): Promise<PlantDetail | null> {
  const rows = await db
    .select({
      id: plants.id,
      slug: plants.slug,
      koreanName: plants.koreanName,
      scientificName: plants.scientificName,
      family: plants.family,
      genus: plants.genus,
      origin: plants.origin,
      updatedAt: plants.updatedAt,
      climateScoreByRegion: plantMetrics.climateScoreByRegion,
      indoorOutdoorClass: plantMetrics.indoorOutdoorClass,
      difficultyScore: plantMetrics.difficultyScore,
      petSafetyScoreDog: plantMetrics.petSafetyScoreDog,
      petSafetyScoreCat: plantMetrics.petSafetyScoreCat,
      childSafetyScore: plantMetrics.childSafetyScore,
      toxicityNotes: plantMetrics.toxicityNotes,
      lightLuxMin: plantMetrics.lightLuxMin,
      lightLuxMax: plantMetrics.lightLuxMax,
      waterFreqDays: plantMetrics.waterFreqDays,
      tempMinC: plantMetrics.tempMinC,
      tempMaxC: plantMetrics.tempMaxC,
      humidityMinPct: plantMetrics.humidityMinPct,
      humidityMaxPct: plantMetrics.humidityMaxPct,
      flowerMeaning: plantMetrics.flowerMeaning
    })
    .from(plants)
    .innerJoin(plantMetrics, eq(plants.id, plantMetrics.plantId))
    .where(eq(plants.slug, slug))
    .limit(1);

  const plant = rows[0];

  if (!plant) {
    return null;
  }

  const climateScore = getClimateScore(plant.climateScoreByRegion);

  return {
    id: plant.id,
    slug: plant.slug,
    koreanName: plant.koreanName,
    scientificName: plant.scientificName,
    family: plant.family,
    genus: plant.genus,
    origin: plant.origin,
    climateScore,
    climateGrade: getClimateGrade(climateScore),
    indoorOutdoorClass: plant.indoorOutdoorClass,
    difficultyScore: plant.difficultyScore,
    petSafetyScoreDog: plant.petSafetyScoreDog,
    petSafetyScoreCat: plant.petSafetyScoreCat,
    childSafetyScore: plant.childSafetyScore,
    toxicityNotes: plant.toxicityNotes,
    lightLuxMin: plant.lightLuxMin,
    lightLuxMax: plant.lightLuxMax,
    waterFreqDays: plant.waterFreqDays,
    tempMinC: plant.tempMinC,
    tempMaxC: plant.tempMaxC,
    humidityMinPct: plant.humidityMinPct,
    humidityMaxPct: plant.humidityMaxPct,
    flowerMeaningPrimary: getPrimaryMeaning(plant.flowerMeaning),
    updatedAt: plant.updatedAt
  };
}

export type PlantCard = {
  slug: string;
  koreanName: string;
  climateScore: number;
  climateGrade: string;
  difficultyScore: number | null;
};

export type PlantImage = {
  url: string;
  source: string;
  license: string;
  attribution: string | null;
  width: number | null;
  height: number | null;
};

export async function getPrimaryPlantImage(plantId: number): Promise<PlantImage | null> {
  // is_primary 우선, 없으면 첫 번째 이미지
  const rows = await db
    .select({
      url: plantImages.url,
      source: plantImages.source,
      license: plantImages.license,
      attribution: plantImages.attribution,
      width: plantImages.width,
      height: plantImages.height
    })
    .from(plantImages)
    .where(eq(plantImages.plantId, plantId))
    .orderBy(desc(plantImages.isPrimary))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    url: row.url ? row.url.split("|")[0].trim() : ""
  };
}

export type { PlantNameMap };

export async function getPlantNameSlugMap(): Promise<PlantNameMap> {
  const rows = await db
    .select({ koreanName: plants.koreanName, slug: plants.slug })
    .from(plants)
    .orderBy(asc(plants.id));
  return buildUniquePlantNameSlugMap(rows);
}

export async function getSuggestedPlants(limit = 3, preferIndoor = false): Promise<PlantCard[]> {
  const base = db
    .select({
      slug: plants.slug,
      koreanName: plants.koreanName,
      climateScoreByRegion: plantMetrics.climateScoreByRegion,
      difficultyScore: plantMetrics.difficultyScore
    })
    .from(plants)
    .innerJoin(plantMetrics, eq(plants.id, plantMetrics.plantId));

  const rows = await (preferIndoor
    ? base.where(eq(plantMetrics.indoorOutdoorClass, "indoor")).orderBy(sql`RANDOM()`).limit(limit * 4)
    : base.orderBy(sql`RANDOM()`).limit(limit * 4));

  return rows
    .map((r) => {
      const score = getClimateScore(r.climateScoreByRegion);
      return { slug: r.slug, koreanName: r.koreanName, climateScore: score, climateGrade: getClimateGrade(score), difficultyScore: r.difficultyScore };
    })
    .sort((a, b) => b.climateScore - a.climateScore)
    .slice(0, limit);
}

export async function getPlantSitemapItems(): Promise<PlantSitemapItem[]> {
  return db
    .select({
      slug: plants.slug,
      updatedAt: plants.updatedAt
    })
    .from(plants)
    .innerJoin(plantMetrics, eq(plants.id, plantMetrics.plantId));
}

/** About 페이지 콘텐츠 현황용: 상세 가이드가 있는 식물 수와 기후 데이터 적용 지역 수 */
export async function getCoverageCounts(): Promise<{ plants: number; regions: number }> {
  const [plantRows, regionRows] = await Promise.all([
    db
      .select({ total: count() })
      .from(plants)
      .innerJoin(plantMetrics, eq(plants.id, plantMetrics.plantId)),
    db.select({ total: count() }).from(regions)
  ]);
  return { plants: plantRows[0]?.total ?? 0, regions: regionRows[0]?.total ?? 0 };
}
