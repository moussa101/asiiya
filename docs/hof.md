# Hof

This note is the documentation of Hof, of Hof University of Applied Sciences, and of the studies behind Asiiya. The papers named here are papers from Hof. They come from the bachelor-thesis literature list for Machine Learning in Spatial Parsing, and from the Hof University research record.

I want to stay at Hof. I love Hof, and I love the colour blue for democracy. I want to start my internship here.

## The town and the university

Hof is the town. Hochschule Hof, Hof University of Applied Sciences, stands at Alfons-Goppel-Platz 1, 95028 Hof.

The Institute for Information Systems, iisys, is the university institute behind this work. Prof. Dr. Claus Atzenbeck leads the Visual Analytics research group there. His Hof work includes spatial hypertext, spatial parsing, and the reading of structures that people leave implicit on a board.

Dr. Peter Nürnberg's working method is the one this desk already follows: one vertical slice at a time, and an acceptance check a person can observe.

The name on the parser credit is Abdulrahman Mousa. The Hof address is `amousa@hof-university.de`. The thesis title on the literature list is Machine Learning in Spatial Parsing, at Hof University of Applied Sciences.

The people this note is for are the people of Hof and the people of the university: students, supervisors, and anyone in Hof who opens a trip, a board, or a paper from iisys.

## The studies

The studies ask how a person arranges information in space, and how a machine can read that arrangement.

Spatial hypertext lets a person show a relation by proximity, colour, or shape, without first writing the relation down. A spatial parser is the machine that tries to read those implicit structures. Schedel and Atzenbeck, both of Hof University, state that problem in *Spatio-Temporal Parsing in Spatial Hypermedia* (2016). Spatial hypertext "represents associations between chunks of information by spatial or visual attributes (such as proximity, color, shape, etc.)." Their paper adds time: objects edited close together in a session are treated as more strongly related. In their user surveys, the parser that used space and time came closer to what the participants meant than a parser that used space or appearance alone.

Asiiya is a small desk for that same question. A traveler places home, outbound, stay, and return on a board. The parser reads the centres, the spacing, and the alignment. The reading is a sentence about the layout. The live path does not fit a model.

## The psychological side of the studies

The psychological part of these studies is about how a person takes in a spatial layout, and about what that layout can carry.

*Apprehending Hypertext* (Nürnberg and Atzenbeck, Hof University, with Astrid Ensslin, University of Regensburg, 2026) argues that spatial hypertext is taken in by apprehension. People notice proximity, density, repetition, and visual rhythm, often in parallel, and not only by reading one link after another. Some of that noticing is conscious. Some of it is not. The paper treats spatial layout as a medium of cognition, alongside reading and writing.

*PAIRWISE – From Spatial Structure to Knowledge* (Roßner, Eidloth, and Atzenbeck, Hof University, 2024) asks whether a spatial arrangement can stand for knowledge. Participants rated how strongly ten concepts were related. The study then compared those ratings with the distances in spatial structures the participants themselves made. The two measures moved together: Kendall's tau was 0.754. The authors' conclusion is that spatial arrangements may systematically reflect and encode knowledge.

*Spatially Arranging is Knowing* (Lisa Roßner, Sabine Slowik, Claus Atzenbeck, and Peter Nürnberg, 2026; Atzenbeck and Nürnberg of Hof University) treats the act of arranging as an act of knowing. Meaning can emerge while things are placed, grouped, and set beside each other, before every relation has been given a fixed name. Ambiguity is kept as a working condition for interpretation.

Two Hof user studies compare a spatial layout with a list. *Spatial Layout versus List Layout* (Roßner and Atzenbeck, Hof University, with Tom Gross, University of Bamberg, 2021) and *The Effects of Spatial Visualization versus Ranked Lists on Quality, Time Efficiency, and Interaction* (the same authors, 2022) report a between-subject study with 43 participants. The spatial group finished the search task in less time, 162.5 seconds against 251.6 seconds, and moved through the space more. The number of topics they wrote down, and their satisfaction, differed only slightly, and those differences were not statistically significant. The 2022 paper adds that the visualization influenced how people behaved during the task.

These papers are about perception, attention, knowledge, and behaviour with a spatial layout. They are the psychological side of the studies. Asiiya uses that side as the reason the trip is a board. The desk does not measure a traveler's mind, mood, or health. A reading describes the cards. A consented reading may be kept for later study. A refusal stores no coordinates and writes no training row.

## Hof papers used here

| Year | Paper | Hof authors on the paper | What this note takes from it |
| --- | --- | --- | --- |
| 2016 | Spatio-Temporal Parsing in Spatial Hypermedia | Thomas Schedel, Claus Atzenbeck | A parser reads implicit spatial structure, and time can bring that reading closer to what a person meant |
| 2021 | Spatial Layout versus List Layout: A Comparative Study | Daniel Roßner, Claus Atzenbeck | A spatial layout and a list are different ways of working through the same suggestions |
| 2022 | The Effects of Spatial Visualization versus Ranked Lists on Quality, Time Efficiency, and Interaction | Daniel Roßner, Claus Atzenbeck | The spatial view changed task time and navigation in the 43-person study |
| 2024 | PAIRWISE – From Spatial Structure to Knowledge | Daniel Roßner, Lisa Eidloth, Claus Atzenbeck | Distances in a human-made layout tracked the relatedness people stated |
| 2026 | Apprehending Hypertext | Peter Nürnberg, Claus Atzenbeck | A spatial layout is apprehended, including by parallel and partly subconscious noticing |
| 2026 | Spatially Arranging is Knowing | Claus Atzenbeck, Peter Nürnberg | Arranging is itself a way of knowing |

The full thesis list, including papers from outside Hof, stays in the pypalm literature workbook. This note uses the Hof papers.

## The desk

Asiiya is the desk in this folder. Sign-in comes first. Onboarding comes next. The board opens after onboarding. English is the source. German, Kazakh, and Russian sit beside it. The name on every screen is Asiiya.

```bash
npm install
npm run dev
```

Open http://localhost:5174.

The sprint record is [system-design.md](system-design.md).
