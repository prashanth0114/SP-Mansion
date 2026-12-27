export type RentWidgetProps = {
  heading: string;
  total: string;
  rows: { name: string; amount: string; when: string; late: boolean }[];
};
