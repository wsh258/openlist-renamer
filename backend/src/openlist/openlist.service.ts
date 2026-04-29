import { BadRequestException, Injectable } from "@nestjs/common";
import axios, { AxiosInstance } from "axios";
import { AppConfigService } from "../config/app-config.service";
import type { OpenListFile } from "../media/media.types";

@Injectable()
export class OpenListService {
  constructor(private readonly config: AppConfigService) {}

  async list(path: string, refresh = false): Promise<OpenListFile[]> {
    const startedAt = Date.now();
    console.log(`[openlist] list path=${path}`);
    const data = await this.request("/api/fs/list", { path, password: "", refresh, page: 1, per_page: 200 });
    console.log(`[openlist] list ok path=${path} count=${data.content?.length ?? 0} ms=${Date.now() - startedAt}`);
    return data.content ?? [];
  }

  async testConnection() {
    const files = await this.list("/", false);
    return { ok: true, itemCount: files.length };
  }

  async rename(path: string, name: string) {
    console.log(`[openlist] rename path=${path} name=${name}`);
    await this.request("/api/fs/rename", { path, name });
  }

  async mkdir(path: string) {
    console.log(`[openlist] mkdir path=${path}`);
    try {
      await this.request("/api/fs/mkdir", { path });
    } catch (error: any) {
      const message = error?.message || String(error);
      if (/exist|exists|已存在|存在/i.test(message)) return;
      throw error;
    }
  }

  async move(srcDir: string, dstDir: string, names: string[]) {
    if (!names.length || srcDir === dstDir) return;
    console.log(`[openlist] move src=${srcDir} dst=${dstDir} count=${names.length}`);
    await this.request("/api/fs/move", { src_dir: srcDir, dst_dir: dstDir, names });
  }

  async batchRename(srcDir: string, renameObjects: Array<{ src_name: string; new_name: string }>) {
    if (!renameObjects.length) return;
    console.log(`[openlist] batchRename dir=${srcDir} count=${renameObjects.length}`);
    await this.request("/api/fs/batch_rename", { src_dir: srcDir, rename_objects: renameObjects });
  }

  private async client(): Promise<AxiosInstance> {
    const baseURL = await this.config.getValue("openlistBaseUrl");
    const token = await this.config.getValue("openlistToken");
    if (!baseURL) throw new BadRequestException("OpenList 地址未配置");
    if (!/^https?:\/\//i.test(baseURL)) throw new BadRequestException("OpenList 地址必须以 http:// 或 https:// 开头");
    if (!token) throw new BadRequestException("OpenList Token 未配置");
    return axios.create({
      baseURL,
      timeout: 30000,
      headers: { Authorization: this.formatAuthorization(token) }
    });
  }

  private formatAuthorization(token: string) {
    return token.trim();
  }

  private async request(endpoint: string, body: unknown) {
    try {
      const client = await this.client();
      const response = await client.post(endpoint, body);
      if (response.data?.code !== 200) {
        throw new BadRequestException(response.data?.message || `OpenList 请求失败: ${endpoint}`);
      }
      return response.data.data;
    } catch (error: any) {
      if (error?.getStatus) throw error;
      const message = error.response?.data?.message || error.message || "OpenList 请求失败";
      console.error(`[openlist] request failed endpoint=${endpoint} message=${message}`);
      throw new BadRequestException(message);
    }
  }
}
