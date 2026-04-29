import * as nock from "nock";
import { OpenListService } from "./openlist.service";

describe("OpenListService", () => {
  const config = {
    getValue: jest.fn(async (key: string) => {
      if (key === "openlistBaseUrl") return "https://openlist.test";
      if (key === "openlistToken") return "token";
      return "";
    })
  };
  const service = new OpenListService(config as never);

  afterEach(() => nock.cleanAll());

  it("calls list API", async () => {
    nock("https://openlist.test")
      .post("/api/fs/list", { path: "/", password: "", refresh: false, page: 1, per_page: 200 })
      .matchHeader("authorization", "token")
      .reply(200, { code: 200, message: "success", data: { content: [{ name: "a.mkv", is_dir: false }] } });
    await expect(service.list("/")).resolves.toEqual([{ name: "a.mkv", is_dir: false }]);
  });

  it("calls batch rename API", async () => {
    nock("https://openlist.test")
      .post("/api/fs/batch_rename", { src_dir: "/d", rename_objects: [{ src_name: "old.mkv", new_name: "new.mkv" }] })
      .reply(200, { code: 200, message: "success", data: null });
    await expect(service.batchRename("/d", [{ src_name: "old.mkv", new_name: "new.mkv" }])).resolves.toBeUndefined();
  });

  it("throws on OpenList non-success code", async () => {
    nock("https://openlist.test").post("/api/fs/rename").reply(200, { code: 500, message: "boom" });
    await expect(service.rename("/d/a.mkv", "b.mkv")).rejects.toThrow("boom");
  });
});
