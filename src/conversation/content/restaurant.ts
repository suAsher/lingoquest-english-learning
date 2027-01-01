import type { TurnResolver } from "../content-types";
import { choice, yes } from "./shared";

const settings = {
  practice: {
    name: "Park Kitchen",
    people: "two",
    peopleZh: "两",
    wait: "fifteen",
    featured: "chicken soup",
    diet: "no meat",
    dietZh: "不吃肉",
    first: "vegetable soup",
    firstZh: "蔬菜汤",
    second: "salad",
    secondZh: "沙拉",
    restriction: "I don't eat meat.",
  },
  baseline: {
    name: "Market Kitchen",
    people: "three",
    peopleZh: "三",
    wait: "twenty",
    featured: "noodles with nuts",
    diet: "no nuts",
    dietZh: "不能吃坚果",
    first: "vegetable rice",
    firstZh: "蔬菜饭",
    second: "plain soup",
    secondZh: "清汤",
    restriction: "I can't eat nuts.",
  },
  followup: {
    name: "River Kitchen",
    people: "four",
    peopleZh: "四",
    wait: "ten",
    featured: "pasta with cheese",
    diet: "no dairy",
    dietZh: "不吃乳制品",
    first: "vegetable rice",
    firstZh: "蔬菜饭",
    second: "tomato soup",
    secondZh: "番茄汤",
    restriction: "I don't eat dairy.",
  },
} as const;

export const resolveRestaurant: TurnResolver = (variant, nodeId, slots) => {
  const c = settings[variant];
  if (!c) return null;
  if (nodeId === "need")
    return {
      id: nodeId,
      expressionId: "request",
      partner: `Welcome to ${c.name}. How many people are in your group, and would you like to sit inside or outside?`,
      intent: `你们共${c.peopleZh}个人来吃饭。说明人数，并选择室内或室外座位。`,
      focus: "同时说明人数和座位偏好，帮助服务员安排桌子。",
      choices: [
        choice(
          "outside",
          `${c.peopleZh}个人，想坐室外`,
          [
            `A table for ${c.people} outside, please.`,
            `There are ${c.people} of us. Could we sit outside?`,
          ],
          { people: c.people, seating: "outside" },
          "wait",
        ),
        choice(
          "inside",
          `${c.peopleZh}个人，想坐室内`,
          [
            `A table for ${c.people} inside, please.`,
            `There are ${c.people} of us. Could we sit inside?`,
          ],
          { people: c.people, seating: "inside" },
          "menu",
        ),
      ],
    };
  if (
    slots.people !== c.people ||
    !["inside", "outside"].includes(slots.seating)
  )
    return null;
  if (nodeId === "wait") {
    if (slots.seating !== "outside") return null;
    return {
      id: nodeId,
      expressionId: "change",
      partner: `The tables outside are full. You can wait ${c.wait} minutes, or sit inside now. What would you prefer?`,
      intent: "室外座位满了。决定等待，或改为现在坐室内。",
      focus: "明确是否愿意等待，选择室内时要说清新的座位安排。",
      choices: [
        choice(
          "wait",
          "愿意等室外座位",
          [
            "We'll wait for a table outside, please.",
            "We don't mind waiting. We'd like to sit outside.",
          ],
          { waited: "yes" },
          "menu",
        ),
        choice(
          "move",
          "改坐室内，现在用餐",
          [
            "We'll sit inside instead, please.",
            "We'd prefer to sit inside now.",
          ],
          { seating: "inside" },
          "menu",
        ),
      ],
    };
  }
  if (slots.seating === "outside" && slots.waited !== "yes") return null;
  if (nodeId === "menu")
    return {
      id: nodeId,
      expressionId: "problem",
      partner: `Here is your table for ${slots.people}, ${slots.seating}. Today's special is ${c.featured}. What would you like?`,
      intent: `你${c.dietZh}，特色菜不合适。说明限制并请店员确认${c.firstZh}或${c.secondZh}是否可以。`,
      focus: `先说明${c.dietZh}，再请店员确认替代菜符合要求；只换菜名还不够。`,
      choices: [
        choice(
          "first-meal",
          `${c.dietZh}，确认${c.firstZh}符合要求`,
          [
            `${c.restriction} Could you check if I can have ${c.first}?`,
            `Could you check that the ${c.first} has ${c.diet}?`,
          ],
          { meal: c.first, diet: c.diet },
          "adjust",
        ),
        choice(
          "second-meal",
          `${c.dietZh}，确认${c.secondZh}符合要求`,
          [
            `${c.restriction} Could you check if I can have ${c.second}?`,
            `Could you check that the ${c.second} has ${c.diet}?`,
          ],
          { meal: c.second, diet: c.diet },
          "adjust",
        ),
      ],
    };
  if (
    ![c.first, c.second].includes(slots.meal as typeof c.first) ||
    slots.diet !== c.diet
  )
    return null;
  if (nodeId === "adjust")
    return {
      id: nodeId,
      expressionId: "preference",
      partner: `The kitchen has confirmed: ${slots.meal}, with ${slots.diet}. Would you like water or orange juice with your meal?`,
      intent: "店员已经确认饮食要求。再选择随餐饮料要水还是橙汁。",
      focus: "说清随餐饮料，同时保留已经确认的饮食要求。",
      choices: [
        choice(
          "water",
          "随餐想喝水",
          ["Water with my meal, please.", "I'd like water to drink, please."],
          { drink: "water" },
          "confirm",
        ),
        choice(
          "juice",
          "随餐想喝橙汁",
          [
            "Orange juice with my meal, please.",
            "I'd like orange juice to drink, please.",
          ],
          { drink: "orange juice" },
          "confirm",
        ),
      ],
    };
  if (!["water", "orange juice"].includes(slots.drink)) return null;
  if (nodeId === "confirm") {
    const other = slots.drink === "water" ? "orange juice" : "water";
    return {
      id: nodeId,
      expressionId: "confirm",
      partner: `So, a table for ${slots.people} ${slots.seating}, ${slots.meal} with ${slots.diet}, and ${slots.drink} to drink. Is that right?`,
      intent: "核对人数、座位、饮食要求和饮料。确认订单，或最后调整饮料。",
      focus: "确认订单符合自己的要求；调整时明确指出新的饮料。",
      choices: [
        choice("confirm", "订单正确，请这样安排", [...yes], {}, null),
        choice(
          "change-drink",
          `饮料改成${other === "water" ? "水" : "橙汁"}`,
          [
            `Actually, I'd like ${other} to drink, please.`,
            `Could you change my drink to ${other}, please?`,
          ],
          { drink: other },
          null,
        ),
      ],
    };
  }
  return null;
};
