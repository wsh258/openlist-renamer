import { render } from "@testing-library/vue";
import { describe, expect, it } from "vitest";
import { createRouter, createWebHistory } from "vue-router";
import ElementPlus from "element-plus";
import LoginView from "./LoginView.vue";

describe("LoginView", () => {
  it("renders login form", () => {
    const router = createRouter({ history: createWebHistory(), routes: [{ path: "/", component: LoginView }] });
    const { getByRole, getByPlaceholderText } = render(LoginView, {
      global: { plugins: [router, ElementPlus] }
    });
    expect(getByRole("heading", { name: "登录" })).toBeTruthy();
    expect(getByPlaceholderText("用户名")).toBeTruthy();
    expect(getByPlaceholderText("密码")).toBeTruthy();
  });
});
