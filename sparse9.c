#include <windows.h>
#include <winioctl.h>
#include <stdio.h>
#include <stdlib.h>
#define OK(x) do{if(!(x)){fprintf(stderr,"line %d error %lu\n",__LINE__,GetLastError());return 2;}}while(0)
int main(int argc,char **argv){
 HANDLE h=GetStdHandle(STD_INPUT_HANDLE);
 BY_HANDLE_FILE_INFORMATION f; DWORD got;
 OK(argc==3 && GetFileInformationByHandle(h,&f));
 OK(f.nNumberOfLinks==1 && !(f.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && !(f.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT));
 WCHAR volume[64]; DWORD flags;
 OK(GetVolumeInformationByHandleW(h,NULL,0,NULL,NULL,&flags,volume,64));
 OK(!wcscmp(volume,L"NTFS") && (flags & FILE_SUPPORTS_SPARSE_FILES));
 OK(!(f.dwFileAttributes & (FILE_ATTRIBUTE_ENCRYPTED|FILE_ATTRIBUTE_COMPRESSED)));
 if(!strcmp(argv[1],"probe")){
  FILE_COMPRESSION_INFO initial;
  OK(GetFileInformationByHandleEx(h,FileCompressionInfo,&initial,sizeof initial));
  printf("%lld\n",initial.CompressedFileSize.QuadPart);
  return 0;
 }
 WCHAR path[2048];DWORD count=GetFinalPathNameByHandleW(h,path,2048,0);
 OK(count && count<2048 && wcsstr(path,L"\\work\\stage9-") && !wcscmp(wcsrchr(path,L'\\'),L"\\working.arc"));
 unsigned long long size=((unsigned long long)f.nFileSizeHigh<<32)|f.nFileSizeLow;
 unsigned long long n=strtoull(argv[1],NULL,10);
 OK(size==strtoull(argv[2],NULL,10)&&n<=size&&(n==size||!(n%65536)));
 if(!(f.dwFileAttributes & FILE_ATTRIBUTE_SPARSE_FILE))
  OK(DeviceIoControl(h,FSCTL_SET_SPARSE,NULL,0,NULL,0,&got,NULL));
 if(n){
  FILE_ZERO_DATA_INFORMATION range={0}; range.BeyondFinalZero.QuadPart=n;
  OK(DeviceIoControl(h,FSCTL_SET_ZERO_DATA,&range,sizeof range,NULL,0,&got,NULL));
 }
 OK(FlushFileBuffers(h));
 FILE_COMPRESSION_INFO ci;
 OK(GetFileInformationByHandleEx(h,FileCompressionInfo,&ci,sizeof ci));
 printf("%lld\n",ci.CompressedFileSize.QuadPart);
 return 0;
}
