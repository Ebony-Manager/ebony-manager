import { describe, expect, it } from "vitest";
import { itemFeatures } from "./features";

describe("itemFeatures", () => {
  it("lee LED, vidrio y metal de la descripción", () => {
    expect(
      itemFeatures("fabricado en melamina hidrófugo color por definir, suministro e instalación de luz LED 3000K, puertas de vidrio fume 6mm con perfil metálico negro, sistema de apertura gola."),
    ).toEqual(["led", "vidrio", "metal"]);
  });
  it("lo que dice «no incluye» o «sin» no cuenta", () => {
    expect(itemFeatures("se contempla tablillas. No incluye manigueta, brazo con cierre automatico ni estructura metálica.")).toEqual([]);
    expect(itemFeatures("sistema de apertura gola, no incluye tirador.")).toEqual([]);
    expect(itemFeatures("No incluye ningun tipo de tirador.")).toEqual([]);
    expect(itemFeatures("mueble sin luz LED, con espejo claro")).toEqual(["vidrio"]);
    expect(itemFeatures("no incluye LED. Incluye tirador.")).toEqual(["tirador"]);
  });
  it("la receta cuenta aunque la descripción no lo diga", () => {
    expect(itemFeatures("fabricado en melamina", ["modulos", "iluminacion", "tapiceria"])).toEqual(["led", "tapiceria"]);
  });
  it("«incluye tirador» sí cuenta; «gola» no", () => {
    expect(itemFeatures("herrajería cierre suave, incluye tirador.")).toEqual(["tirador"]);
    expect(itemFeatures("sistema de apertura gola")).toEqual([]);
  });
});
