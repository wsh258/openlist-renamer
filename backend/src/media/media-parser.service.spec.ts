import { MediaParserService } from "./media-parser.service";

describe("MediaParserService", () => {
  const service = new MediaParserService();

  it("formats tv episode with subtitle group", () => {
    expect(
      service.formatTvName({
        title: "葬送的芙莉莲",
        season: 1,
        episode: 8,
        subtitleGroup: "字幕组",
        ext: ".mkv"
      })
    ).toBe("葬送的芙莉莲S01E08[字幕组].mkv");
  });

  it("formats tv episode without empty subtitle group brackets", () => {
    expect(
      service.formatTvName({
        title: "葬送的芙莉莲",
        season: 1,
        episode: 8,
        ext: ".mkv"
      })
    ).toBe("葬送的芙莉莲S01E08.mkv");
  });

  it("formats movie", () => {
    expect(service.formatMovieName({ title: "铃芽之旅", year: 2022, ext: ".mkv" })).toBe("铃芽之旅(2022).mkv");
  });

  it("formats movie with subtitle group", () => {
    expect(
      service.formatMovieName({
        title: "Movie Title",
        year: 2022,
        subtitleGroup: "Fansub Group",
        ext: ".mkv"
      })
    ).toBe("Movie Title(2022)[Fansub Group].mkv");
  });

  it("pairs subtitles with same basename and language suffixes", () => {
    const files = [
      { name: "Old.Name.S01E08.mkv", is_dir: false },
      { name: "Old.Name.S01E08.ass", is_dir: false },
      { name: "Old.Name.S01E08.zh-Hans.srt", is_dir: false },
      { name: "Old.Name.S01E08.sc.ass", is_dir: false },
      { name: "Other.srt", is_dir: false }
    ];
    expect(service.findPairedSubtitles("Old.Name.S01E08.mkv", files).map((file) => file.name)).toEqual([
      "Old.Name.S01E08.ass",
      "Old.Name.S01E08.zh-Hans.srt",
      "Old.Name.S01E08.sc.ass"
    ]);
  });

  it("keeps subtitle language suffix when renaming", () => {
    expect(service.subtitleSuffix("Old.Name.S01E08.mkv", "Old.Name.S01E08.SC.ass")).toBe(".SC.ass");
    expect(service.subtitleSuffix("Old.Name.S01E08.mkv", "Old.Name.S01E08.TC.ass")).toBe(".TC.ass");
    expect(service.subtitleSuffix("Old.Name.S01E08.mkv", "Old.Name.S01E08.zh-Hans.srt")).toBe(".zh-Hans.srt");
    expect(service.formatTvName({
      title: "日本三国",
      season: 1,
      episode: 1,
      subtitleGroup: "字幕组",
      ext: service.subtitleSuffix("old.mkv", "old.SC.ass")
    })).toBe("日本三国S01E01[字幕组].SC.ass");
  });


  it("sanitizes illegal filename characters", () => {
    expect(service.sanitizeSegment('a/b:c*?"<>|')).toBe("abc");
  });

  it("parses anime bracket episode names", () => {
    const parsed = service.parse("[亿次研同好会&三明治摆烂组] 日本三国 NipponSangoku [01][1080P][HEVC-10bit][简繁日内封].mkv");
    expect(parsed).toMatchObject({
      mediaType: "tv",
      title: "日本三国 NipponSangoku",
      season: 1,
      episode: 1,
      subtitleGroup: "亿次研同好会&三明治摆烂组"
    });
  });
});
