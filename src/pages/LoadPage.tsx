/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, message, Spin } from 'antd';
import DeleteOutlined from '@ant-design/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/DownloadOutlined';
import InboxOutlined from '@ant-design/icons/InboxOutlined';
import PieChartOutlined from '@ant-design/icons/PieChartOutlined';
import QuestionCircleOutlined from '@ant-design/icons/QuestionCircleOutlined';
import dayjs from 'dayjs';
import { useGlobalContext } from 'context/GlobalContext';
import { ClearDataButton } from 'components/ClearDataButton';
import { FriendLinks } from 'components/FriendLinks';
import { REPOSITORY_URL } from 'const';
import { parseExcel, parseJson } from 'parser';
import mergeData from 'parser/mergeData';
import { TParsedData } from 'types';
import downloadExcel from 'utils/downloadExcel';
import { siteRoot } from 'utils/site';

type ParsedFile =
  | { name: string; status: 'success'; data: TParsedData }
  | { name: string; status: 'error'; error: string };
type FileEntry = ParsedFile | { name: string; status: 'pending' };

async function parseFile(file: File): Promise<ParsedFile> {
  const { name } = file;
  try {
    if (/\.xlsx$/i.test(name))
      return { name, status: 'success', data: await parseExcel(await file.arrayBuffer()) };
    if (/\.json$/i.test(name))
      return { name, status: 'success', data: parseJson(JSON.parse(await file.text())) };
    return { name, status: 'error', error: '请选择 .xlsx 或 .json 文件' };
  } catch (error) {
    if (error instanceof SyntaxError)
      return { name, status: 'error', error: 'JSON 格式错误，请检查文件内容' };
    const reason = error instanceof Error ? error.message : '';
    return { name, status: 'error', error: reason || '无法读取文件，请检查文件格式' };
  }
}

function summary({ all }: TParsedData) {
  const from = dayjs(all[0].date).format('YYYY-MM-DD');
  const to = dayjs(all[all.length - 1].date).format('YYYY-MM-DD');
  return (
    <>
      时间范围：<time>{from}</time>
      {from !== to && (
        <>
          {' '}
          至 <time>{to}</time>
        </>
      )}
      <span
        css={css`
          white-space: nowrap;
        `}
      >
        （共 {all.length.toLocaleString('zh-CN')} 抽）
      </span>
    </>
  );
}

function mergeFiles(files: FileEntry[]) {
  if (!files.length) return;
  if (!files.every((file) => file.status === 'success')) return;
  const data = files.map((file) => file.data);
  const merged = mergeData(data);
  const total = data.reduce((count, file) => count + file.all.length, 0);
  return { data: merged, duplicates: total - merged.all.length };
}

const uploadStyle = css`
  width: 100%;
  display: grid;
  gap: 8px;
  justify-items: center;
  text-wrap: balance;
  padding: 32px 16px;
  border: 1px dashed #bfbfbf;
  border-radius: 6px;
  background: #fafafa;
  cursor: pointer;
  &:hover:enabled,
  &:focus-visible {
    border-color: #1890ff;
    background: #f0f8ff;
  }
  &:disabled {
    cursor: wait;
  }
  strong {
    font-size: 16px;
    font-weight: normal;
  }
`;

export function LoadPage() {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const { analyze, saved, resume, storageError, busy: saving } = useGlobalContext();
  const parsing = files.some((file) => file.status === 'pending');
  const busy = parsing || downloading || saving;
  const result = useMemo(() => mergeFiles(files), [files]);

  // 浏览器前进或后退离开导入页后，忽略尚未解析完的文件。
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function addFiles(batch: File[]) {
    if (busy || !batch.length) return;
    setError('');
    setFiles([...files, ...batch.map(({ name }) => ({ name, status: 'pending' as const }))]);
    // 按选择顺序一起提交整批结果，避免先解析完的文件单独进入分析页。
    const parsed = await Promise.all(batch.map(parseFile));
    if (!mounted.current) return;
    if (!files.length && parsed.length === 1) {
      const [file] = parsed;
      if (file.status === 'success') return analyze(file.data);
      setError(`${file.name}：${file.error}`);
      setFiles([]);
      return;
    }
    setFiles([...files, ...parsed]);
  }

  async function exportExcel() {
    if (!result) return;
    setDownloading(true);
    try {
      await downloadExcel(result.data);
    } catch (error) {
      message.error('Excel 导出失败，请保留原文件并重试。');
      console.error(error);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <main
      css={css`
        max-width: 632px;
        margin: 0 auto;
        padding: 32px 16px;
        display: grid;
        gap: 16px;
        .ant-alert-content {
          overflow-wrap: anywhere;
        }
        time {
          white-space: nowrap;
        }
      `}
    >
      <h1
        css={css`
          text-align: center;
          font-size: 24px;
          margin: 0;
        `}
      >
        原神祈愿分析
      </h1>
      {saved && (
        <section
          aria-label='上次分析记录'
          css={css`
            padding: 16px 20px;
            border: 1px solid #c9dff5;
            border-radius: 6px;
            background: #f5faff;
            color: #253348;
            h2 {
              font-size: 16px;
              margin: 0 0 4px;
            }
            p {
              margin: 0;
            }
            small {
              color: #586c82;
              font-size: 13px;
            }
            footer {
              display: flex;
              flex-wrap: wrap;
              gap: 8px;
              margin-top: 12px;
            }
          `}
        >
          <h2>上次分析记录</h2>
          <p>{summary(saved.data)}</p>
          <small>上次更新于 <time>{dayjs(saved.updatedAt).format('YYYY-MM-DD HH:mm')}</time></small>
          <footer>
            <Button type='primary' disabled={busy} onClick={resume}>继续上次分析</Button>
            <ClearDataButton disabled={busy} />
          </footer>
        </section>
      )}
      {storageError && (
        <Alert type='warning' showIcon message={storageError} action={<ClearDataButton disabled={busy} />} />
      )}
      <input
        ref={input}
        type='file'
        accept='.xlsx,.json'
        multiple
        hidden
        disabled={busy}
        onChange={(event) => {
          const batch = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          addFiles(batch);
        }}
      />
      <button
        type='button'
        css={uploadStyle}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          addFiles(Array.from(event.dataTransfer.files));
        }}
      >
        {parsing ? (
          <Spin size='large' />
        ) : (
          <InboxOutlined style={{ fontSize: 48, color: '#1890ff' }} />
        )}
        <strong>
          {parsing
            ? '正在解析文件…'
            : files.length
              ? '点击或拖拽到此处追加文件'
              : '点击选择抽卡记录文件或拖拽到此处'}
        </strong>
        <span>支持 .xlsx 和 .json，多个文件会自动合并去重</span>
        <span>请只合并同一账号的记录</span>
      </button>
      <a
        css={css`
          justify-self: center;
          color: #1465bb;
          font-size: 16px;
        `}
        href={new URL('export.html', siteRoot).href}
        target='_blank'
        rel='noopener noreferrer'
      >
        <QuestionCircleOutlined aria-hidden /> 如何获取祈愿历史记录？
      </a>
      {error && <Alert type='error' showIcon message={error} />}
      {files.map((file, index) => (
        <Alert
          key={index}
          showIcon
          type={file.status === 'pending' ? 'info' : file.status}
          message={file.name}
          description={
            file.status === 'success' ? (
              <>解析成功 · {summary(file.data)}</>
            ) : file.status === 'error' ? (
              `解析失败：${file.error}`
            ) : (
              '正在解析…'
            )
          }
          action={
            <Button
              type='text'
              danger
              aria-label={`删除 ${file.name}`}
              icon={<DeleteOutlined />}
              disabled={busy}
              onClick={() => setFiles(files.filter((_, i) => i !== index))}
            />
          }
        />
      ))}
      {files.length > 0 && (
        <section
          aria-label='合并结果'
          css={css`
            text-align: center;
          `}
        >
          {result ? (
            <Alert
              type='info'
              message='合并结果'
              description={
                <>
                  {summary(result.data)}
                  <br />
                  已去除 {result.duplicates} 条重复记录
                </>
              }
            />
          ) : (
            !parsing && (
              <Alert type='warning' showIcon message='请删除解析失败的文件后再导出或继续分析' />
            )
          )}
          <div
            css={css`
              display: flex;
              justify-content: center;
              gap: 12px;
              flex-wrap: wrap;
              margin: 16px 0 8px;
            `}
          >
            <Button
              type='primary'
              icon={<DownloadOutlined />}
              disabled={!result || saving}
              loading={downloading}
              onClick={exportExcel}
            >
              导出 Excel
            </Button>
            <Button
              icon={<PieChartOutlined />}
              disabled={!result || busy}
              onClick={() => result && analyze(result.data)}
            >
              继续分析
            </Button>
          </div>
          <span>部分手机浏览器可能不支持导出 Excel 文件</span>
        </section>
      )}
      <Alert
        message={
          <>
            抽卡记录仅在本地浏览器中解析和保存，文件不会上传。导入新数据后将覆盖上次分析记录，你可以随时清除本地数据。请妥善保留原始文件。
            <Button type='link' href={REPOSITORY_URL} target='_blank' rel='noopener noreferrer'>
              GitHub 仓库
            </Button>
          </>
        }
        type='warning'
        showIcon
      />
      <FriendLinks mode='bottom' visible />
    </main>
  );
}
