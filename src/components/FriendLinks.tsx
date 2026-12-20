/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { Tooltip } from 'antd';
import { FONT_FAMILY } from 'const';
import { useGlobalContext } from 'context/GlobalContext';
import { FC } from 'react';

interface FriendLinksProps {
  mode: 'left' | 'bottom';
  visible?: boolean;
}

type LinkType = {
  title: string;
  link: string;
  tip: string;
};

const Links: LinkType[] = [
  {
    title: '上游原始实现',
    link: 'https://github.com/voderl/genshin-gacha-analyzer',
    tip: '查看 voderl 的原始项目源码',
  },
];
const EllipsisStyle = css`
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;
const Separator = () => <>/</>;
export const FriendLinks: FC<FriendLinksProps> = ({ mode, visible }) => {
  const { isVertical } = useGlobalContext();
  if (visible === false) return <></>;
  if (mode === 'bottom') {
    if (!isVertical && visible !== true) return <></>;
    return (
      <div
        css={css`
          text-align: center;
          font-size: 14px;
          padding-bottom: 12px;
          font-family: ${FONT_FAMILY};
        `}
      >
        <span>友情链接：</span>
        {Links.reduce((acc, { title, link, tip }, index) => {
          if (index === 0) acc.push(<Separator key='first' />);
          acc.push(
            <span
              key={title}
              css={css`
                padding: 8px 12px;
              `}
            >
              <Tooltip title={tip} placement='top'>
                <a target='_blank' href={link}>
                  {title}
                </a>
              </Tooltip>
            </span>,
          );
          acc.push(<Separator key={`separator-${title}`} />);
          return acc;
        }, [] as any[])}
      </div>
    );
  }
  return (
    <div
      css={css`
        position: absolute;
        width: 100%;
        text-align: center;
        bottom: 20px;
        left: 0px;
        padding: 0;
        & > ul {
          padding-left: 0px;
        }
      `}
    >
      <span css={EllipsisStyle}>友情链接：</span>
      <ul>
        {Links.map(({ title, link, tip }) => (
          <li key={title} css={EllipsisStyle}>
            <Tooltip title={tip} placement='right'>
              <a target='_blank' href={link}>
                {title}
              </a>
            </Tooltip>
          </li>
        ))}
      </ul>
    </div>
  );
};
