export const PACKAGED_SERVER_DIR: string;

export function copyStandaloneServer(
  standaloneDir: string,
  resourcesDir: string,
): Promise<string>;

export default function afterPack(context: {
  appOutDir: string;
  packager: {
    projectDir: string;
    getResourcesDir(appOutDir: string): string;
  };
}): Promise<void>;
