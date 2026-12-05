export type Config = {
  tabTitle: string;
  title: string;
  author: string;
  authorUrl: string;
  useImageNameAsTitle: boolean;
  useAutoNav: boolean;
  addGps: boolean;
  mapUrlTemplate: string;
} & ServerConfig;

export type ServerConfig = {
  useServer: boolean;
  serverPort: number;
  openBrowser: boolean;
};

export const defaultConfig: Config = {
  tabTitle: "",
  title: "",
  author: "",
  authorUrl: "",
  useImageNameAsTitle: false,
  useAutoNav: false,
  addGps: false,
  mapUrlTemplate: "",

  useServer: false,
  serverPort: 3600,
  openBrowser: false,
};
