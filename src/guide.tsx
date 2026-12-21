import { useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import ArrowLeftOutlined from '@ant-design/icons/ArrowLeftOutlined';
import CopyOutlined from '@ant-design/icons/CopyOutlined';
import DownOutlined from '@ant-design/icons/DownOutlined';
import { Button } from 'antd';
import exportScript from '../assets/excel-from-gacha.js?raw';
import './App.css';
import './guide.css';

declare const __EXPORT_INTEGRITY__: string;

const english = document.documentElement.lang === 'en';
const loadError = english
  ? 'Could not load or verify the script. Refresh the guide and review the source.'
  : '脚本加载或校验失败，请刷新教程并查看完整脚本。';

const loader = `document.head.append(Object.assign(document.createElement('script'), {
  src: 'https://gzxu.github.io/genshin-gacha-analyzer/assets/excel-from-gacha.js',
  charset: 'utf-8',
  integrity: '${__EXPORT_INTEGRITY__}',
  crossOrigin: 'anonymous',
  referrerPolicy: 'no-referrer',
  onerror: () => console.error('${loadError}')
}))`;

function CodeBlock({ code, label }: { code: string; label: string }) {
  const contents = useRef<HTMLElement>(null);
  const [status, setStatus] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus(english ? 'Copied' : '已复制');
    } catch {
      if (contents.current) window.getSelection()?.selectAllChildren(contents.current);
      setStatus(english ? 'Please select and copy the code manually.' : '请手动选中并复制代码。');
    }
  }

  return (
    <div className='code-block'>
      <pre tabIndex={0}>
        <code ref={contents}>{code}</code>
      </pre>
      <div className='copy-row'>
        <Button
          type='primary'
          icon={<CopyOutlined aria-hidden />}
          onClick={copy}
          onBlur={() => setStatus('')}
        >
          {label}
        </Button>
        <span role='status'>{status}</span>
      </div>
    </div>
  );
}

function ScriptPanel() {
  const [expanded, setExpanded] = useState(false);
  const showLabel = english ? 'View full script' : '查看完整脚本';
  const hideLabel = english ? 'Hide full script' : '收起完整脚本';
  return (
    <>
      <CodeBlock code={loader} label={english ? 'Copy code' : '复制代码'} />
      <button
        type='button'
        className='toggle-source'
        aria-expanded={expanded}
        aria-controls='export-source'
        onClick={() => setExpanded(!expanded)}
      >
        <DownOutlined aria-hidden rotate={expanded ? 180 : 0} />
        {expanded ? hideLabel : showLabel}
      </button>
      <div id='export-source' hidden={!expanded}>
        {expanded && (
          <>
            <p>
              {english
                ? 'This is the full excel-from-gacha.js file. After reviewing it, you can run it in place of the short code above.'
                : '以下是 excel-from-gacha.js 的完整源码。审阅后也可以直接复制运行，只需运行一种代码。'}
            </p>
            <CodeBlock code={exportScript} label={english ? 'Copy full script' : '复制完整脚本'} />
          </>
        )}
      </div>
    </>
  );
}

function Guide() {
  const cloud = (
    <a href='https://ys.mihoyo.com/cloud/' target='_blank' rel='noopener noreferrer'>
      {english ? 'Genshin Impact Cloud (云原神)' : '云原神网页版'}
    </a>
  );

  return (
    <main className='guide'>
      <header>
        <a href='./'>
          <ArrowLeftOutlined /> {english ? 'Genshin Wish Analyzer' : '原神祈愿分析'}
        </a>
        <nav aria-label={english ? 'Language' : '语言'}>
          <a href='./export.html' lang='zh-CN' aria-current={!english && 'page'}>
            中文
          </a>
          <a href='./export-en.html' lang='en' aria-current={english && 'page'}>
            English
          </a>
        </nav>
      </header>
      <h1>{document.title}</h1>
      <p>
        {english ? (
          <>
            <strong>Mainland China servers only.</strong> International servers are currently
            unsupported. The exported workbook is in Chinese.
          </>
        ) : (
          <>
            <strong>本教程适用于国服，暂不支持国际服。</strong>导出的 Excel 文件为中文。
          </>
        )}
      </p>
      <ol>
        <li>
          <h2>{english ? 'Open the cloud game' : '打开云原神'}</h2>
          <p>
            {english ? (
              <>On a computer, open {cloud} in Chrome. Sign in and enter the game.</>
            ) : (
              <>在电脑上用 Chrome 浏览器打开{cloud}，登录账号并进入游戏。</>
            )}
          </p>
        </li>
        <li>
          <h2>{english ? 'Open your wish history' : '打开祈愿历史记录'}</h2>
          <p>
            {english ? (
              <>
                Open <strong>Wish (祈愿)</strong> and select <strong>History (历史记录)</strong>.
                Wait for the records to appear.
              </>
            ) : (
              <>在游戏中打开「祈愿」，点击「历史记录」，等待记录加载完成。</>
            )}
          </p>
        </li>
        <li>
          <h2>{english ? 'Open the history frame in its own tab' : '单独打开历史记录页面'}</h2>
          <p>
            {english ? (
              <>
                Right-click inside the history table and choose <strong>View frame source</strong>.
                In the new tab, remove only the <code className='prefix'>view-source:</code> prefix
                from the address bar. Leave the rest unchanged and press <kbd>Enter</kbd>.
              </>
            ) : (
              <>
                在历史记录表格内点击右键，选择「查看框架源代码」。在新标签页的地址栏中，仅删除开头的{' '}
                <code className='prefix'>view-source:</code>，保留其余内容，按回车打开。
              </>
            )}
          </p>
          <aside>
            {english
              ? 'This address contains a temporary access key. Never share the URL or screenshots that show the address bar.'
              : '该网址包含临时鉴权信息。请勿分享网址或带有地址栏的截图。'}
          </aside>
        </li>
        <li>
          <h2>{english ? 'Run the export script' : '运行导出脚本'}</h2>
          <p>
            {english ? (
              <>
                In the new wish history tab, press <kbd>F12</kbd> and select{' '}
                <strong>Console</strong>. Read any security warnings from Chrome and review the script
                below. If you understand and trust it, paste the code into the console and press{' '}
                <kbd>Enter</kbd>.
              </>
            ) : (
              <>
                在刚打开的祈愿历史记录页按 <kbd>F12</kbd>，选择「控制台」（Console）。如果 Chrome
                显示安全警告，请先阅读提示。确认理解并信任下方脚本后，将代码粘贴到控制台，按回车运行。
              </>
            )}
          </p>
          <p>
            {english
              ? 'This code loads the script from GitHub Pages and verifies it against the version below. The script reads your wishes from miHoYo and loads ExcelJS from cdnjs to create the file in your browser.'
              : '这段代码从 GitHub Pages 加载脚本，并校验它与下方源码是否一致。脚本从米哈游接口读取记录，从 cdnjs 加载 ExcelJS，在浏览器中生成文件。'}
          </p>
          <ScriptPanel />
        </li>
        <li>
          <h2>{english ? 'Download and import the workbook' : '下载并导入文件'}</h2>
          <p>
            {english ? (
              <>
                Keep the tab open until Chrome downloads{' '}
                <code>原神抽卡记录导出_YYYYMMDD_HHMMSS.xlsx</code>. Select or drop the file on the
                analyzer home page. If the access key expires, repeat from step 2.
              </>
            ) : (
              <>
                保持页面打开，等待浏览器自动下载 <code>原神抽卡记录导出_日期_时间.xlsx</code>
                。回到分析首页选择或拖入文件即可。若提示鉴权失败，请从第 2 步重新打开历史记录。
              </>
            )}
          </p>
          <Button type='primary' href='./'>
            {english ? 'Return to the analyzer to import your file' : '返回首页导入文件'}
          </Button>
        </li>
      </ol>
    </main>
  );
}

ReactDOM.render(<Guide />, document.getElementById('root'));
