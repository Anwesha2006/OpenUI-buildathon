import "server-only";
import { shuffle, type CaseData } from "./game";
import type { Setup, Source } from "../contracts";
function saved(id: string, title: string, url: string): Source {
  return {
    id,
    title,
    url,
    excerpt: "",
    provider: "Saved reference",
    endpoint: "",
    retrievedAt: null,
    runId: null,
  };
}
export function fixture(theme: Setup["theme"]): CaseData {
  const heritage = "https://whc.unesco.org/en/list/";
  const science = theme === "Science Archive";
  const config =
    theme === "Lost Places"
      ? {
          title: "Island of Giants",
          brief:
            "Two island records are buried in a mixed archive. Identify the island that sent them.",
          sources: [
            saved("s1", "UNESCO · Rapa Nui National Park", heritage + "715/"),
            saved(
              "s2",
              "NASA · Easter Island",
              "https://science.nasa.gov/earth/earth-observatory/easter-island-2845/",
            ),
            saved("s3", "UNESCO · Stonehenge and Avebury", heritage + "373/"),
            saved("s4", "UNESCO · Nubian monuments", heritage + "88/"),
          ],
          files: [
            [
              "Sculpture survey",
              "Polynesian settlers raised huge stone figures called moai. The island’s Indigenous name starts with R.",
              "s1",
            ],
            [
              "Megalith register",
              "In southern England, large stones form circles within a wider prehistoric landscape.",
              "s3",
            ],
            [
              "Orbital photograph",
              "The island lies more than 2,000 miles from both Tahiti and mainland Chile.",
              "s2",
            ],
            [
              "Temple inventory",
              "A group of monuments in Egypt’s Aswan region includes the temples at Abu Simbel.",
              "s4",
            ],
          ],
          first:
            "Select the two files that describe the same remote Polynesian island.",
          last: "Which island sent the signal? Attach the sculpture and distance records.",
          keys: ["e1", "e3"],
          support: ["e1", "e3"],
          answers: ["Rapa Nui", "Tahiti", "Malta", "Madeira"],
          hints: [
            "Look for an island culture and a measurement of isolation.",
            "The sculptors’ island is thousands of miles from Tahiti. Check its first letter.",
          ],
          reason:
            "Rapa Nui, also called Easter Island, is home to the moai. The space station photograph places it far from Tahiti and Chile. The other sites are in England and Egypt.",
        }
      : science
        ? {
            title: "The Long Flyby",
            brief:
              "Recover the route of a deep-space probe and identify the spacecraft behind four transmissions.",
            sources: [
              saved(
                "s1",
                "NASA · Voyager 2 mission record",
                "https://science.nasa.gov/mission/voyager/voyager-2/",
              ),
              saved(
                "s2",
                "NASA · Voyager at ten",
                "https://science.nasa.gov/missions/voyager-program/voyager-celebrates-its-10th-anniversary/",
              ),
            ],
            files: [
              [
                "Neptune",
                "In 1989 the probe flew above the cloud tops of Neptune, the last of four giant planets on its route.",
                "s1",
              ],
              [
                "Saturn",
                "The spacecraft passed Saturn in August 1981, after its twin had already visited.",
                "s2",
              ],
              [
                "Jupiter",
                "The second member of the Voyager pair encountered Jupiter in July 1979.",
                "s1",
              ],
              [
                "Uranus",
                "The probe reached Uranus in January 1986, the first spacecraft to visit it.",
                "s1",
              ],
            ],
            first:
              "Order the four planetary encounters from earliest to latest.",
            last: "Which probe made this journey? Attach the first and last encounters.",
            keys: ["e3", "e2", "e4", "e1"],
            support: ["e3", "e1"],
            answers: ["Voyager 2", "Voyager 1", "Pioneer 10", "Galileo"],
            hints: [
              "Inspect each planet’s file. The trip spans ten years.",
              "Check the twin mentioned in the first encounter and the planet visited in 1989.",
            ],
            reason:
              "Voyager 2 reached Jupiter in 1979, Saturn in 1981, Uranus in 1986 and Neptune in 1989. It was the first probe to visit all four giant planets.",
          }
        : {
            title: "Three Voices",
            brief:
              "An archive lost its catalogue labels. Reunite the inscriptions and identify the object.",
            sources: [
              saved(
                "s1",
                "British Museum · Hieroglyphs exhibition guide, p. 22",
                "https://www.britishmuseum.org/sites/default/files/2022-10/Hieroglyphs_unlocking_ancient_Egypt_large_print_guide_The_British_Museum.pdf#page=22",
              ),
              saved("s2", "UNESCO · Rapa Nui National Park", heritage + "715/"),
            ],
            files: [
              [
                "Lower inscription",
                "Greek lettering survives on a fragment recovered at Rashid, a port also known as Rosette.",
                "s1",
              ],
              [
                "Material analysis",
                "The broken slab is granodiorite. Soldiers found it in July 1799.",
                "s1",
              ],
              [
                "Script index",
                "The two Egyptian scripts on the fragment are hieroglyphic and Demotic.",
                "s1",
              ],
              [
                "Field sketch",
                "A survey shows monumental sculptures made by a Polynesian community.",
                "s2",
              ],
            ],
            first:
              "Which two files describe writing systems on the same object?",
            last: "Identify the object. Attach the file naming its discovery site and the file identifying its material.",
            keys: ["e1", "e3"],
            support: ["e1", "e2"],
            answers: [
              "Rosetta Stone",
              "Parthenon frieze",
              "Cyrus Cylinder",
              "Sutton Hoo helmet",
            ],
            hints: [
              "Focus on scripts, excluding the composition of the rock.",
              "The port’s European name gave the object its name. Pair that record with the rock analysis.",
            ],
            reason:
              "The Rosetta Stone was found at Rashid in 1799. It is a broken granodiorite slab with Greek, Demotic and hieroglyphic writing. Its name comes from the port.",
          };
  const files = config.files.map(([title, summary, sourceId], i) => ({
    id: "e" + (i + 1),
    title,
    summary,
    sourceId,
    ...(theme === "Lost Places" && i === 2 ? { photo: "orbit" as const } : {}),
  }));
  const choices = shuffle(config.answers).map((label, i) => ({
    id: "a" + i,
    label,
  }));
  return {
    title: config.title,
    brief: config.brief,
    files,
    sources: config.sources.map((s) => ({
      ...s,
      excerpt: files
        .filter((f) => f.sourceId === s.id)
        .map((f) => f.summary)
        .join(" "),
    })),
    puzzles: [
      {
        kind: science ? "sort" : "classify",
        prompt: config.first,
        count: config.keys.length,
        options: files.map((f) => ({ id: f.id, label: f.title })),
      },
      { kind: "deduction", prompt: config.last, count: 2, options: choices },
    ],
    markers: science
      ? ["1979", "1989"]
      : theme === "Lost Places"
        ? ["moai", "Tahiti"]
        : ["Rashid", "granodiorite"],
    keys: [config.keys, config.support],
    answer: choices.find((o) => o.label === config.answers[0])!.id,
    hints: [config.hints[0], config.hints[1]],
    reason: config.reason,
  };
}
